import { Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import { config } from '../config';
import { automationService } from '../services/automation.service';
import { cvOptimizerService } from '../services/cv.optimizer.service';
import { pdfGeneratorService } from '../services/pdf.generator.service';
import { scrapingService } from '../services/scraping.service';
import { notificationService } from '../services/notification.service';
import { aiGenerationService } from '../services/ai.generation.service';
import { Application } from '../models/Application';
import { auditService } from '../services/audit.service';
import { logger } from '../utils/logger';
import mongoose from 'mongoose';

const connection = new IORedis(config.redisUrl, { maxRetriesPerRequest: null });

// Connect to MongoDB for workers
async function connectDB() {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(config.mongoUri);
    logger.info('Workers connected to MongoDB');
  }
}

// ─── Application Execution Worker ───
const applicationWorker = new Worker(
  'application-queue',
  async (job: Job) => {
    await connectDB();
    const { applicationId } = job.data;
    logger.info('Processing application', { applicationId, jobId: job.id });
    await automationService.executeApplication(applicationId);
  },
  {
    connection,
    concurrency: config.app.maxConcurrentAutomations,
    limiter: {
      max: 5,
      duration: 60000, // Max 5 applications per minute
    },
  }
);

applicationWorker.on('completed', (job) => {
  logger.info('Application job completed', { jobId: job.id });
});
applicationWorker.on('failed', (job, err) => {
  logger.error('Application job failed', { jobId: job?.id, error: err.message });
});

// ─── CV Generation Worker ───
const cvGenerationWorker = new Worker(
  'cv-generation-queue',
  async (job: Job) => {
    await connectDB();
    const { userId, masterCvId, parsedJob } = job.data;

    if (job.name === 'create-master-cv') {
      await cvOptimizerService.createMasterCV(userId);
    } else if (job.name === 'create-job-cv') {
      await cvOptimizerService.createJobSpecificCV(userId, masterCvId, parsedJob);
    }
  },
  { connection, concurrency: 3 }
);

cvGenerationWorker.on('failed', (job, err) => {
  logger.error('CV generation failed', { jobId: job?.id, error: err.message });
});

// ─── PDF Generation Worker ───
const pdfGenerationWorker = new Worker(
  'pdf-generation-queue',
  async (job: Job) => {
    await connectDB();
    const { cvId, userId } = job.data;
    await pdfGeneratorService.generatePDF(cvId, userId);
  },
  { connection, concurrency: 3 }
);

pdfGenerationWorker.on('failed', (job, err) => {
  logger.error('PDF generation failed', { jobId: job?.id, error: err.message });
});

// ─── Scraping Worker ───
const scrapingWorker = new Worker(
  'scraping-queue',
  async (job: Job) => {
    await connectDB();
    const { searchTerms, categories, maxPerPlatform } = job.data;

    if (job.name === 'deep-scrape') {
      await scrapingService.deepScrape(searchTerms, categories, maxPerPlatform);
    } else if (job.name === 'scrape-url') {
      await scrapingService.scrapeAndParseJob(job.data.url);
    }
  },
  { connection, concurrency: 1 }  // Low concurrency for scraping
);

scrapingWorker.on('failed', (job, err) => {
  logger.error('Scraping failed', { jobId: job?.id, error: err.message });
});

// ─── Notification Worker ───
const notificationWorker = new Worker(
  'notification-queue',
  async (job: Job) => {
    await connectDB();
    await notificationService.notify(job.data);
  },
  { connection, concurrency: 5 }
);

notificationWorker.on('failed', (job, err) => {
  logger.error('Notification failed', { jobId: job?.id, error: err.message });
});

// ─── Response Classification Worker ───
const responseWorker = new Worker(
  'response-classification-queue',
  async (job: Job) => {
    await connectDB();
    const { applicationId, emailText } = job.data;

    const classification = await aiGenerationService.classifyResponse(emailText);

    const app = await Application.findById(applicationId);
    if (app) {
      app.responseType = classification.type;
      app.responseDate = new Date();
      app.responseDetails = classification.summary;
      app.responseRawText = emailText;

      if (classification.interviewDate) {
        app.interviewDate = new Date(classification.interviewDate);
      }

      await app.save();
      await auditService.log(
        applicationId,
        'response_classified',
        `Response classified as: ${classification.type}. ${classification.summary}`,
        'response-agent',
        { confidence: classification.confidence }
      );

      // Notify user of positive responses
      if (['positive', 'interview', 'offer'].includes(classification.type)) {
        const populatedApp = await Application.findById(applicationId).populate('jobId');
        const jobData = (populatedApp as any)?.jobId;

        await notificationService.notifyPositiveResponse(
          app.userId.toString(),
          jobData?.title || 'Unknown',
          jobData?.company || 'Unknown',
          classification.type,
          classification.summary
        );
      }
    }
  },
  { connection, concurrency: 2 }
);

responseWorker.on('failed', (job, err) => {
  logger.error('Response classification failed', { jobId: job?.id, error: err.message });
});

logger.info('All workers started');

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('Shutting down workers...');
  await Promise.all([
    applicationWorker.close(),
    cvGenerationWorker.close(),
    pdfGenerationWorker.close(),
    scrapingWorker.close(),
    notificationWorker.close(),
    responseWorker.close(),
  ]);
  process.exit(0);
});
