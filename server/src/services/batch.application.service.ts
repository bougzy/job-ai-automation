import { v4 as uuidv4 } from 'uuid';
import { Application } from '../models/Application';
import { Job, IJob } from '../models/Job';
import { CV } from '../models/CV';
import { Profile } from '../models/Profile';
import { User } from '../models/User';
import { jobMatchingService } from './job.matching.service';
import { cvOptimizerService } from './cv.optimizer.service';
import { aiGenerationService } from './ai.generation.service';
import { atsValidationService } from './ats.validation.service';
import { jobFreshnessService } from './job.freshness.service';
import { auditService } from './audit.service';
import { applicationQueue } from '../queues';
import { config } from '../config';
import { NotFoundError } from '../utils/errors';
import { logger } from '../utils/logger';

export class BatchApplicationService {
  /**
   * Create a batch of applications for qualified jobs
   */
  async createBatch(
    userId: string,
    jobIds: string[],
    mode: 'manual' | 'assisted' | 'automatic',
    options?: { generateCoverLetters?: boolean; optimizeCVs?: boolean }
  ): Promise<{ batchId: string; applicationIds: string[]; skipped: string[] }> {
    const user = await User.findById(userId);
    if (!user) throw new NotFoundError('User');

    const profile = await Profile.findOne({ userId });
    if (!profile) throw new NotFoundError('Profile');

    // Check daily quota
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayCount = await Application.countDocuments({
      userId,
      createdAt: { $gte: todayStart },
    });

    const maxDaily = user.settings.maxDailyApplications || config.app.maxDailyApplications;
    const remaining = maxDaily - todayCount;
    if (remaining <= 0) {
      throw new Error(`Daily application limit reached (${maxDaily}). Try again tomorrow.`);
    }

    // Get master CV
    let masterCv: any = await CV.findOne({ userId, type: 'master' });
    if (!masterCv) {
      masterCv = await cvOptimizerService.createMasterCV(userId);
    }

    const batchId = uuidv4();
    const applicationIds: string[] = [];
    const skipped: string[] = [];

    // Limit to remaining quota
    const jobsToProcess = jobIds.slice(0, remaining);

    for (const jobId of jobsToProcess) {
      try {
        const job = await Job.findById(jobId);
        if (!job) {
          skipped.push(jobId);
          continue;
        }

        // Enforce freshness for automatic mode
        if (mode === 'automatic') {
          const { isFresh } = jobFreshnessService.reassessAge(job.postedDate || null);
          if (!isFresh || !job.freshness?.autoApplyEligible) {
            skipped.push(jobId);
            logger.info('Job skipped - not fresh enough for auto-apply', { jobId, title: job.title });
            continue;
          }
        }

        // Check for duplicate applications
        const existing = await Application.findOne({ userId, jobId });
        if (existing) {
          skipped.push(jobId);
          continue;
        }

        // Score job fit
        const fitScore = jobMatchingService.score(profile, job);

        // Optionally create job-specific CV
        let cvToUse: any = masterCv;
        if (options?.optimizeCVs) {
          try {
            const jobSpecificCv = await cvOptimizerService.createJobSpecificCV(
              userId,
              masterCv._id.toString(),
              job.toObject() as any
            );
            cvToUse = jobSpecificCv;
          } catch (err) {
            logger.warn('Failed to create job-specific CV, using master', { error: err });
          }
        }

        // Generate cover letter if requested
        let coverLetter: string | undefined;
        if (options?.generateCoverLetters) {
          try {
            coverLetter = await aiGenerationService.generateCoverLetter(profile, job);
          } catch (err) {
            logger.warn('Failed to generate cover letter', { error: err });
          }
        }

        // Create application record
        const application = new Application({
          userId,
          jobId,
          cvId: cvToUse._id,
          coverLetter,
          atsScore: cvToUse.atsScore?.overall || 0,
          jobFitScore: fitScore.overall,
          status: 'queued',
          mode,
          batchId,
          platform: job.platform,
          auditLog: [{
            timestamp: new Date(),
            action: 'application_created',
            details: `Application created in batch ${batchId}. Mode: ${mode}. Fit score: ${fitScore.overall}`,
            agent: 'batch-service',
          }],
        });

        await application.save();
        applicationIds.push(application._id.toString());

        // Queue for execution if automatic
        if (mode === 'automatic' || mode === 'assisted') {
          await applicationQueue.add('execute-application', {
            applicationId: application._id.toString(),
          }, {
            delay: this.calculateDelay(applicationIds.length),
            attempts: 2,
            backoff: { type: 'exponential', delay: 60000 },
          });
        }
      } catch (error: any) {
        logger.error('Error processing job in batch', { jobId, error: error.message });
        skipped.push(jobId);
      }
    }

    logger.info('Batch created', { batchId, total: jobIds.length, queued: applicationIds.length, skipped: skipped.length });
    return { batchId, applicationIds, skipped };
  }

  /**
   * Get batch status
   */
  async getBatchStatus(batchId: string, userId: string): Promise<{
    total: number;
    submitted: number;
    failed: number;
    pending: number;
    paused: number;
    applications: any[];
  }> {
    const apps = await Application.find({ batchId, userId })
      .populate('jobId', 'title company platform')
      .sort({ createdAt: 1 });

    return {
      total: apps.length,
      submitted: apps.filter(a => a.status === 'submitted').length,
      failed: apps.filter(a => a.status === 'failed').length,
      pending: apps.filter(a => ['queued', 'in_progress'].includes(a.status)).length,
      paused: apps.filter(a => ['paused_captcha', 'paused_mfa'].includes(a.status)).length,
      applications: apps.map(a => ({
        id: a._id,
        job: (a as any).jobId,
        status: a.status,
        atsScore: a.atsScore,
        fitScore: a.jobFitScore,
        appliedAt: a.appliedAt,
        failureReason: a.failureReason,
      })),
    };
  }

  /**
   * Calculate randomized delay between applications (human-like)
   */
  private calculateDelay(index: number): number {
    const { minDelayBetweenApplicationsMs, maxDelayBetweenApplicationsMs } = config.app;
    const baseDelay = index * (minDelayBetweenApplicationsMs + Math.random() * (maxDelayBetweenApplicationsMs - minDelayBetweenApplicationsMs));
    // Add jitter
    const jitter = Math.random() * 10000;
    return Math.round(baseDelay + jitter);
  }
}

export const batchApplicationService = new BatchApplicationService();
