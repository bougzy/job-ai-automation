import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Job } from '../models/Job';
import { Profile } from '../models/Profile';
import { jobParserService } from '../services/job.parser.service';
import { jobMatchingService } from '../services/job.matching.service';
import { scrapingService } from '../services/scraping.service';
import { scrapingQueue } from '../queues';

export async function listJobs(req: AuthRequest, res: Response) {
  const { status, category, page = '1', limit = '20' } = req.query;
  const filter: any = {};
  if (status) filter.status = status;
  if (category) filter.category = category;

  const pageNum = parseInt(page as string, 10);
  const limitNum = parseInt(limit as string, 10);

  const [jobs, total] = await Promise.all([
    Job.find(filter)
      .sort({ discoveredAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .select('-rawHtml'),
    Job.countDocuments(filter),
  ]);

  // If user has a profile, include fit scores
  const profile = await Profile.findOne({ userId: req.userId });
  const jobsWithScores = profile
    ? jobs.map(j => ({
        ...j.toObject(),
        fitScore: jobMatchingService.score(profile, j),
      }))
    : jobs.map(j => j.toObject());

  res.json({ jobs: jobsWithScores, total, page: pageNum, pages: Math.ceil(total / limitNum) });
}

export async function getJob(req: AuthRequest, res: Response) {
  const job = await Job.findById(req.params.id).select('-rawHtml');
  if (!job) return res.status(404).json({ error: 'Job not found' });

  const profile = await Profile.findOne({ userId: req.userId });
  const fitScore = profile ? jobMatchingService.score(profile, job) : null;

  res.json({ job, fitScore });
}

export async function addJobFromUrl(req: AuthRequest, res: Response) {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  const html = await scrapingService.scrapeUrl(url);
  const job = await jobParserService.parseFromHtml(html, url);
  res.status(201).json({ job });
}

export async function addJobFromText(req: AuthRequest, res: Response) {
  const { text, sourceUrl } = req.body;
  if (!text) return res.status(400).json({ error: 'Job description text is required' });

  const job = await jobParserService.parseFromText(text, sourceUrl);
  res.status(201).json({ job });
}

export async function discoverJobs(req: AuthRequest, res: Response) {
  const profile = await Profile.findOne({ userId: req.userId });
  if (!profile) return res.status(400).json({ error: 'Create a profile first' });

  const prefs = profile.toObject().preferences || {};
  const searchTerms = [...(prefs.targetRoles || []), ...(prefs.mustHaveKeywords || [])];
  const categories = prefs.jobCategories || [];

  if (searchTerms.length === 0) {
    return res.status(400).json({ error: 'Set target roles in your preferences first' });
  }

  // Queue the scraping job
  await scrapingQueue.add('deep-scrape', {
    searchTerms,
    categories,
    maxPerPlatform: 15,
  });

  res.json({ message: 'Job discovery started. Check back in a few minutes for results.' });
}

export async function deleteJob(req: AuthRequest, res: Response) {
  const job = await Job.findByIdAndDelete(req.params.id);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json({ message: 'Job deleted' });
}
