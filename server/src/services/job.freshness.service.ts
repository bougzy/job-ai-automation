import dayjs from 'dayjs';
import * as cheerio from 'cheerio';
import { JobFreshness } from '../types';
import { config } from '../config';
import { logger } from '../utils/logger';

export class JobFreshnessService {
  /**
   * Assess the freshness of a job posting.
   * Uses multiple signals in priority order:
   * 1. JSON-LD structured data (highest confidence)
   * 2. Page metadata / HTML attributes
   * 3. Heuristic text parsing ("Posted X days ago")
   * 4. Unknown (blocks auto-apply)
   */
  assess(html: string, jsonLd: any, aiExtractedDate?: string): JobFreshness {
    // Try JSON-LD first (highest confidence)
    if (jsonLd) {
      const date = jsonLd.datePosted || jsonLd.dateCreated || jsonLd.datePublished;
      if (date) {
        return this.buildResult(date, 'high', 'json-ld');
      }
    }

    // Try HTML meta tags
    const metaDate = this.extractFromMeta(html);
    if (metaDate) {
      return this.buildResult(metaDate, 'medium', 'meta-tag');
    }

    // Try heuristic text parsing
    const heuristicDate = this.extractFromHeuristic(html);
    if (heuristicDate) {
      return this.buildResult(heuristicDate, 'low', 'heuristic');
    }

    // Try AI-extracted date
    if (aiExtractedDate) {
      const parsed = dayjs(aiExtractedDate);
      if (parsed.isValid()) {
        return this.buildResult(aiExtractedDate, 'low', 'ai-extraction');
      }
    }

    // Unknown freshness - block auto-apply
    return {
      postedDate: null,
      ageHours: null,
      confidence: 'unknown',
      source: 'none',
      isFresh: false,
      autoApplyEligible: false,
    };
  }

  /**
   * Re-assess freshness for a batch of jobs (periodic check)
   */
  reassessAge(postedDate: string | Date | null): { isFresh: boolean; ageHours: number | null } {
    if (!postedDate) return { isFresh: false, ageHours: null };

    const posted = dayjs(postedDate);
    if (!posted.isValid()) return { isFresh: false, ageHours: null };

    const ageHours = dayjs().diff(posted, 'hour');
    return {
      isFresh: ageHours <= config.app.jobFreshnessHours,
      ageHours,
    };
  }

  private buildResult(dateStr: string, confidence: 'high' | 'medium' | 'low', source: string): JobFreshness {
    const posted = dayjs(dateStr);
    if (!posted.isValid()) {
      return {
        postedDate: null,
        ageHours: null,
        confidence: 'unknown',
        source,
        isFresh: false,
        autoApplyEligible: false,
      };
    }

    const ageHours = dayjs().diff(posted, 'hour');
    const isFresh = ageHours <= config.app.jobFreshnessHours;

    return {
      postedDate: posted.toISOString(),
      ageHours,
      confidence,
      source,
      isFresh,
      // Only auto-apply eligible if fresh AND confidence is not unknown
      autoApplyEligible: isFresh && (confidence as string) !== 'unknown',
    };
  }

  private extractFromMeta(html: string): string | null {
    try {
      const $ = cheerio.load(html);

      // Common meta date tags
      const selectors = [
        'meta[property="article:published_time"]',
        'meta[name="date"]',
        'meta[name="publish-date"]',
        'meta[itemprop="datePosted"]',
        'time[datetime]',
        '[data-posted-date]',
        '[data-date]',
      ];

      for (const selector of selectors) {
        const el = $(selector).first();
        if (el.length) {
          const date = el.attr('content') || el.attr('datetime') || el.attr('data-posted-date') || el.attr('data-date');
          if (date && dayjs(date).isValid()) {
            return date;
          }
        }
      }
    } catch (e) {
      logger.debug('Meta date extraction failed', { error: e });
    }
    return null;
  }

  private extractFromHeuristic(html: string): string | null {
    try {
      const $ = cheerio.load(html);
      const text = $('body').text();

      // Common patterns: "Posted 2 hours ago", "3 days ago", "Just posted", etc.
      const patterns = [
        { regex: /posted\s+(\d+)\s+minute/i, unit: 'minute' as const },
        { regex: /posted\s+(\d+)\s+hour/i, unit: 'hour' as const },
        { regex: /posted\s+(\d+)\s+day/i, unit: 'day' as const },
        { regex: /(\d+)\s+minute(?:s)?\s+ago/i, unit: 'minute' as const },
        { regex: /(\d+)\s+hour(?:s)?\s+ago/i, unit: 'hour' as const },
        { regex: /(\d+)\s+day(?:s)?\s+ago/i, unit: 'day' as const },
        { regex: /(\d+)\s+week(?:s)?\s+ago/i, unit: 'week' as const },
        { regex: /just\s+posted/i, unit: 'just' as const },
        { regex: /posted\s+today/i, unit: 'today' as const },
        { regex: /posted\s+yesterday/i, unit: 'yesterday' as const },
      ];

      for (const { regex, unit } of patterns) {
        const match = text.match(regex);
        if (match) {
          if (unit === 'just' || unit === 'today') {
            return dayjs().toISOString();
          }
          if (unit === 'yesterday') {
            return dayjs().subtract(1, 'day').toISOString();
          }
          const amount = parseInt(match[1], 10);
          if (!isNaN(amount)) {
            const mappedUnit = unit === 'week' ? 'day' : unit;
            const multiplier = unit === 'week' ? amount * 7 : amount;
            return dayjs().subtract(multiplier, mappedUnit).toISOString();
          }
        }
      }
    } catch (e) {
      logger.debug('Heuristic date extraction failed', { error: e });
    }
    return null;
  }
}

export const jobFreshnessService = new JobFreshnessService();
