import { Profile } from '../models/Profile';
import { Job } from '../models/Job';
import { User } from '../models/User';
import { Application } from '../models/Application';
import { scrapingService } from '../services/scraping.service';
import { jobParserService } from '../services/job.parser.service';
import { jobMatchingService } from '../services/job.matching.service';
import { cvOptimizerService } from '../services/cv.optimizer.service';
import { batchApplicationService } from '../services/batch.application.service';
import { aiGenerationService } from '../services/ai.generation.service';
import { notificationService } from '../services/notification.service';
import { jobFreshnessService } from '../services/job.freshness.service';
import { auditService } from '../services/audit.service';
import { scrapingQueue } from '../queues';
import { logger } from '../utils/logger';

/**
 * AGENT ORCHESTRATOR
 *
 * Coordinates multiple specialized agents that work together to automate
 * the full job application pipeline:
 *
 * 1. SCOUT AGENT - Discovers new jobs through deep scraping
 * 2. ANALYST AGENT - Parses, scores, and ranks discovered jobs
 * 3. TAILOR AGENT - Optimizes CVs and generates cover letters per job
 * 4. APPLICANT AGENT - Executes batch applications
 * 5. MONITOR AGENT - Tracks responses and classifies outcomes
 * 6. COACH AGENT - Prepares interview materials for positive responses
 */

export class AgentOrchestrator {
  /**
   * Run the full pipeline for a user (called by scheduler)
   */
  async runFullPipeline(userId: string): Promise<{
    jobsFound: number;
    jobsMatched: number;
    applicationsQueued: number;
    errors: string[];
  }> {
    const errors: string[] = [];
    let jobsFound = 0;
    let jobsMatched = 0;
    let applicationsQueued = 0;

    try {
      const user = await User.findById(userId);
      if (!user || !user.settings.autoApplyEnabled) {
        return { jobsFound: 0, jobsMatched: 0, applicationsQueued: 0, errors: ['Auto-apply not enabled'] };
      }

      const profile = await Profile.findOne({ userId });
      if (!profile) {
        return { jobsFound: 0, jobsMatched: 0, applicationsQueued: 0, errors: ['No profile found'] };
      }

      const prefs = profile.toObject().preferences || {};

      // ── PHASE 1: SCOUT AGENT ──
      logger.info('Scout Agent: Starting job discovery', { userId });
      const searchTerms = [
        ...(prefs.targetRoles || []),
        ...(prefs.mustHaveKeywords || []),
      ];

      if (searchTerms.length === 0) {
        errors.push('No search terms configured in preferences');
        return { jobsFound, jobsMatched, applicationsQueued, errors };
      }

      const categories = prefs.jobCategories || [];
      const discovered = await scrapingService.deepScrape(searchTerms, categories, 15);
      jobsFound = discovered.length;
      logger.info('Scout Agent: Discovery complete', { userId, jobsFound });

      // ── PHASE 2: ANALYST AGENT ──
      logger.info('Analyst Agent: Parsing and scoring jobs', { userId });
      const parsedJobs: string[] = [];

      for (const disc of discovered) {
        try {
          if (disc.url) {
            const html = await scrapingService.scrapeUrl(disc.url);
            const job = await jobParserService.parseFromHtml(html, disc.url, disc.platform);

            // Only consider fresh jobs
            if (job.freshness?.autoApplyEligible) {
              parsedJobs.push(job._id.toString());
            }
          }
          // Rate limit
          await new Promise(r => setTimeout(r, 2000 + Math.random() * 3000));
        } catch (err: any) {
          logger.warn('Analyst Agent: Failed to parse job', { url: disc.url, error: err.message });
        }
      }

      // Score all parsed jobs
      const jobs = await Job.find({ _id: { $in: parsedJobs } });
      const scored = jobMatchingService.batchScore(profile, jobs);
      const qualifiedJobs = scored.filter(s => s.fitScore.overall >= 40);
      jobsMatched = qualifiedJobs.length;
      logger.info('Analyst Agent: Scoring complete', { userId, matched: jobsMatched });

      // ── PHASE 3: TAILOR AGENT + APPLICANT AGENT ──
      if (qualifiedJobs.length > 0 && user.settings.autoApplyEnabled) {
        logger.info('Tailor+Applicant Agents: Creating batch applications', { userId, count: qualifiedJobs.length });

        const jobIds = qualifiedJobs.map(q => q.job._id.toString());
        const result = await batchApplicationService.createBatch(userId, jobIds, 'automatic', {
          generateCoverLetters: true,
          optimizeCVs: true,
        });

        applicationsQueued = result.applicationIds.length;
        logger.info('Applicant Agent: Batch created', { userId, queued: applicationsQueued });
      }

      // Notify user of found jobs
      if (jobsMatched > 0) {
        const topJobs = qualifiedJobs.slice(0, 5).map(q => ({
          title: q.job.title,
          company: q.job.company || 'Unknown',
          fitScore: q.fitScore.overall,
        }));
        await notificationService.notifyJobMatch(userId, topJobs);
      }

    } catch (error: any) {
      errors.push(error.message);
      logger.error('Pipeline error', { userId, error: error.message });
    }

    auditService.logSystem('pipeline_complete', `Pipeline for ${userId}`, {
      jobsFound, jobsMatched, applicationsQueued, errors,
    });

    return { jobsFound, jobsMatched, applicationsQueued, errors };
  }

  /**
   * MONITOR AGENT: Check for responses and classify them
   */
  async monitorResponses(userId: string): Promise<void> {
    const pendingApps = await Application.find({
      userId,
      status: 'submitted',
      responseType: 'none',
    }).populate('jobId');

    // In a real implementation, this would check email integrations
    // For now, this is triggered when user manually inputs response text
    logger.info('Monitor Agent: Checking responses', { userId, pending: pendingApps.length });
  }

  /**
   * COACH AGENT: Prepare interview materials for positive responses
   */
  async prepareForInterview(userId: string, applicationId: string): Promise<any> {
    const app = await Application.findById(applicationId).populate('jobId');
    if (!app || app.userId.toString() !== userId) throw new Error('Application not found');

    const profile = await Profile.findOne({ userId });
    if (!profile) throw new Error('Profile not found');

    const job = app.jobId as any;
    const prepMaterials = await aiGenerationService.generateInterviewPrep(profile, job);

    await auditService.log(applicationId, 'interview_prep_generated', 'Coach Agent generated interview prep materials', 'coach-agent');

    return prepMaterials;
  }
}

export const agentOrchestrator = new AgentOrchestrator();

/**
 * SCHEDULER: Periodically run agent pipeline for users with auto-apply enabled
 */
export async function startAgentScheduler(): Promise<void> {
  const INTERVAL = 4 * 60 * 60 * 1000; // Run every 4 hours

  async function run() {
    try {
      const users = await User.find({ 'settings.autoApplyEnabled': true });
      logger.info('Agent Scheduler: Running pipeline for users', { count: users.length });

      for (const user of users) {
        try {
          await agentOrchestrator.runFullPipeline(user._id.toString());
        } catch (err: any) {
          logger.error('Scheduler error for user', { userId: user._id, error: err.message });
        }
        // Spread out executions
        await new Promise(r => setTimeout(r, 30000));
      }
    } catch (err: any) {
      logger.error('Scheduler top-level error', { error: err.message });
    }
  }

  // Initial run after 1 minute
  setTimeout(run, 60000);
  // Then repeat
  setInterval(run, INTERVAL);
  logger.info('Agent Scheduler started', { intervalMs: INTERVAL });
}
