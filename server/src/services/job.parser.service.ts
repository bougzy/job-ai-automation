import { OpenAI } from 'openai';
import * as cheerio from 'cheerio';
import { config } from '../config';
import { ParsedJob } from '../types';
import { Job, IJob } from '../models/Job';
import { jobFreshnessService } from './job.freshness.service';
import { logger } from '../utils/logger';

const openai = new OpenAI({ apiKey: config.openaiApiKey });

export class JobParserService {
  /**
   * Parse a job from a URL by fetching and extracting content
   */
  async parseFromUrl(url: string): Promise<IJob> {
    const existing = await Job.findOne({ sourceUrl: url });
    if (existing) return existing;

    // We'll use Playwright in the scraping engine for actual fetching
    // This service handles the parsing/extraction logic
    throw new Error('Use scraping service to fetch URL content first, then call parseFromHtml');
  }

  /**
   * Parse job details from raw HTML content
   */
  async parseFromHtml(html: string, sourceUrl?: string, platform?: string): Promise<IJob> {
    const $ = cheerio.load(html);

    // Try to extract structured data (JSON-LD) first
    let jsonLd: any = null;
    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const data = JSON.parse($(el).html() || '');
        if (data['@type'] === 'JobPosting' || data.jobTitle) {
          jsonLd = data;
        }
      } catch { /* ignore parse errors */ }
    });

    // Extract visible text for AI parsing
    $('script, style, nav, footer, header').remove();
    const visibleText = $('body').text().replace(/\s+/g, ' ').trim().substring(0, 8000);

    const parsed = await this.aiParseJobDescription(visibleText, jsonLd);
    parsed.sourceUrl = sourceUrl;
    parsed.platform = platform || this.detectPlatform(sourceUrl || '');
    parsed.rawHtml = html.substring(0, 50000); // Store truncated HTML

    // Determine freshness
    const freshness = jobFreshnessService.assess(html, jsonLd, parsed.postedDate);

    const job = new Job({
      ...parsed,
      postedDate: freshness.postedDate ? new Date(freshness.postedDate) : undefined,
      discoveredAt: new Date(),
      freshness: {
        ageHours: freshness.ageHours,
        confidence: freshness.confidence,
        source: freshness.source,
        isFresh: freshness.isFresh,
        autoApplyEligible: freshness.autoApplyEligible,
      },
      status: 'active',
      addedBy: 'user',
    });

    await job.save();
    logger.info('Job parsed and saved', { title: job.title, platform: job.platform });
    return job;
  }

  /**
   * Parse a pasted job description (plain text)
   */
  async parseFromText(text: string, sourceUrl?: string): Promise<IJob> {
    const parsed = await this.aiParseJobDescription(text, null);
    parsed.sourceUrl = sourceUrl;

    const job = new Job({
      ...parsed,
      discoveredAt: new Date(),
      freshness: {
        ageHours: null,
        confidence: 'unknown',
        source: 'manual_paste',
        isFresh: false,
        autoApplyEligible: false, // Cannot verify freshness from pasted text
      },
      status: 'active',
      addedBy: 'user',
    });

    await job.save();
    logger.info('Job parsed from text', { title: job.title });
    return job;
  }

  /**
   * Use AI to extract structured job data from description text
   */
  private async aiParseJobDescription(text: string, jsonLd: any): Promise<ParsedJob> {
    const systemPrompt = `You are a job posting parser. Extract structured data from job descriptions.

Output valid JSON:
{
  "title": "string",
  "company": "string or null",
  "location": "string or null",
  "jobType": "full-time|part-time|contract|freelance|internship or null",
  "remoteType": "remote|hybrid|onsite or null",
  "experienceLevel": "entry|mid|senior|lead|executive or null",
  "requiredSkills": ["string"],
  "preferredSkills": ["string"],
  "keywords": ["string - important terms for ATS matching"],
  "description": "string - concise summary of the role",
  "responsibilities": ["string"],
  "requirements": ["string"],
  "salaryRange": { "min": null, "max": null, "currency": "USD" },
  "postedDate": "ISO date string or null",
  "category": "frontend|backend|fullstack|ai-ml|devops|data|mobile|web3|blockchain|crm|social-media|wordpress|management|design|security|other"
}

Extract ALL relevant keywords for ATS matching including: technologies, frameworks, tools, methodologies, soft skills mentioned.`;

    const userContent = jsonLd
      ? `Structured data found:\n${JSON.stringify(jsonLd, null, 2)}\n\nJob text:\n${text}`
      : `Parse this job posting:\n${text}`;

    const response = await openai.chat.completions.create({
      model: config.openaiModel,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.1,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('AI returned empty response during job parsing');

    return JSON.parse(content) as ParsedJob;
  }

  /**
   * Detect the job platform from URL
   */
  private detectPlatform(url: string): string {
    const platformMap: Record<string, string> = {
      'linkedin.com': 'linkedin',
      'indeed.com': 'indeed',
      'glassdoor.com': 'glassdoor',
      'monster.com': 'monster',
      'ziprecruiter.com': 'ziprecruiter',
      'dice.com': 'dice',
      'stackoverflow.com': 'stackoverflow',
      'angel.co': 'angellist',
      'wellfound.com': 'wellfound',
      'weworkremotely.com': 'weworkremotely',
      'remoteok.com': 'remoteok',
      'web3.career': 'web3career',
      'crypto.jobs': 'cryptojobs',
      'upwork.com': 'upwork',
      'freelancer.com': 'freelancer',
      'toptal.com': 'toptal',
      'github.com/jobs': 'github',
      'lever.co': 'lever',
      'greenhouse.io': 'greenhouse',
      'workday.com': 'workday',
    };

    const lowerUrl = url.toLowerCase();
    for (const [domain, platform] of Object.entries(platformMap)) {
      if (lowerUrl.includes(domain)) return platform;
    }
    return 'other';
  }
}

export const jobParserService = new JobParserService();
