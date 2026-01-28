import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Application } from '../models/Application';
import { batchApplicationService } from '../services/batch.application.service';
import { aiGenerationService } from '../services/ai.generation.service';
import { agentOrchestrator } from '../agents';
import { responseClassificationQueue } from '../queues';
import { Profile } from '../models/Profile';
import { Job } from '../models/Job';

export async function listApplications(req: AuthRequest, res: Response) {
  const { status, page = '1', limit = '20' } = req.query;
  const filter: any = { userId: req.userId };
  if (status) filter.status = status;

  const pageNum = parseInt(page as string, 10);
  const limitNum = parseInt(limit as string, 10);

  const [apps, total] = await Promise.all([
    Application.find(filter)
      .populate('jobId', 'title company platform sourceUrl')
      .populate('cvId', 'name type atsScore')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Application.countDocuments(filter),
  ]);

  res.json({ applications: apps, total, page: pageNum, pages: Math.ceil(total / limitNum) });
}

export async function getApplication(req: AuthRequest, res: Response) {
  const app = await Application.findOne({ _id: req.params.id, userId: req.userId })
    .populate('jobId')
    .populate('cvId');
  if (!app) return res.status(404).json({ error: 'Application not found' });
  res.json({ application: app });
}

export async function createBatch(req: AuthRequest, res: Response) {
  const { jobIds, mode = 'manual', generateCoverLetters = false, optimizeCVs = false } = req.body;

  if (!jobIds || !Array.isArray(jobIds) || jobIds.length === 0) {
    return res.status(400).json({ error: 'jobIds array is required' });
  }

  const result = await batchApplicationService.createBatch(req.userId!, jobIds, mode, {
    generateCoverLetters,
    optimizeCVs,
  });

  res.status(201).json(result);
}

export async function getBatchStatus(req: AuthRequest, res: Response) {
  const status = await batchApplicationService.getBatchStatus(req.params.batchId, req.userId!);
  res.json(status);
}

export async function recordResponse(req: AuthRequest, res: Response) {
  const { emailText } = req.body;
  if (!emailText) return res.status(400).json({ error: 'emailText is required' });

  // Queue response classification
  await responseClassificationQueue.add('classify', {
    applicationId: req.params.id,
    emailText,
  });

  res.json({ message: 'Response queued for classification' });
}

export async function updateResponseManually(req: AuthRequest, res: Response) {
  const { responseType, responseDetails } = req.body;
  const app = await Application.findOne({ _id: req.params.id, userId: req.userId });
  if (!app) return res.status(404).json({ error: 'Application not found' });

  app.responseType = responseType;
  app.responseDetails = responseDetails;
  app.responseDate = new Date();
  await app.save();

  res.json({ application: app });
}

export async function getInterviewPrep(req: AuthRequest, res: Response) {
  const prep = await agentOrchestrator.prepareForInterview(req.userId!, req.params.id);
  res.json({ prep });
}

export async function getDashboardStats(req: AuthRequest, res: Response) {
  const userId = req.userId!;

  const [total, submitted, pending, failed, interviews, offers] = await Promise.all([
    Application.countDocuments({ userId }),
    Application.countDocuments({ userId, status: 'submitted' }),
    Application.countDocuments({ userId, status: { $in: ['queued', 'in_progress'] } }),
    Application.countDocuments({ userId, status: 'failed' }),
    Application.countDocuments({ userId, responseType: 'interview' }),
    Application.countDocuments({ userId, responseType: 'offer' }),
  ]);

  // Today's applications
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayCount = await Application.countDocuments({ userId, createdAt: { $gte: todayStart } });

  // Recent activity
  const recent = await Application.find({ userId })
    .populate('jobId', 'title company')
    .sort({ updatedAt: -1 })
    .limit(10)
    .select('status responseType jobId updatedAt');

  res.json({
    stats: { total, submitted, pending, failed, interviews, offers, todayCount },
    recentActivity: recent,
  });
}

export async function runAutoPipeline(req: AuthRequest, res: Response) {
  const result = await agentOrchestrator.runFullPipeline(req.userId!);
  res.json(result);
}
