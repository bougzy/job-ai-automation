import { Router } from 'express';
import multer from 'multer';
import { authMiddleware } from '../middleware/auth';
import * as auth from '../controllers/auth.controller';
import * as profile from '../controllers/profile.controller';
import * as cv from '../controllers/cv.controller';
import * as job from '../controllers/job.controller';
import * as application from '../controllers/application.controller';
import * as chat from '../controllers/chat.controller';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// ─── Auth ───
router.post('/auth/register', auth.register);
router.post('/auth/login', auth.login);
router.get('/auth/me', authMiddleware, auth.getMe);
router.put('/auth/settings', authMiddleware, auth.updateSettings);

// ─── Profile ───
router.get('/profile', authMiddleware, profile.getProfile);
router.post('/profile/upload-cv', authMiddleware, upload.single('cv'), profile.uploadCV);
router.put('/profile', authMiddleware, profile.updateProfile);
router.put('/profile/preferences', authMiddleware, profile.updatePreferences);
router.post('/profile/skills', authMiddleware, profile.addSkill);
router.delete('/profile/skills/:skillName', authMiddleware, profile.removeSkill);

// ─── CVs ───
router.get('/cvs', authMiddleware, cv.listCVs);
router.get('/cvs/:id', authMiddleware, cv.getCV);
router.post('/cvs/master', authMiddleware, cv.createMasterCV);
router.post('/cvs/job-specific', authMiddleware, cv.createJobSpecificCV);
router.put('/cvs/:id', authMiddleware, cv.updateCV);
router.post('/cvs/:id/prompt', authMiddleware, cv.updateCVFromPrompt);
router.post('/cvs/:id/validate', authMiddleware, cv.validateCV);
router.get('/cvs/:id/pdf', authMiddleware, cv.generatePDF);
router.get('/cvs/:id/preview', authMiddleware, cv.previewHTML);

// ─── Jobs ───
router.get('/jobs', authMiddleware, job.listJobs);
router.get('/jobs/:id', authMiddleware, job.getJob);
router.post('/jobs/from-url', authMiddleware, job.addJobFromUrl);
router.post('/jobs/from-text', authMiddleware, job.addJobFromText);
router.post('/jobs/discover', authMiddleware, job.discoverJobs);
router.delete('/jobs/:id', authMiddleware, job.deleteJob);

// ─── Applications ───
router.get('/applications', authMiddleware, application.listApplications);
router.get('/applications/dashboard', authMiddleware, application.getDashboardStats);
router.get('/applications/:id', authMiddleware, application.getApplication);
router.post('/applications/batch', authMiddleware, application.createBatch);
router.get('/applications/batch/:batchId', authMiddleware, application.getBatchStatus);
router.post('/applications/:id/response', authMiddleware, application.recordResponse);
router.put('/applications/:id/response', authMiddleware, application.updateResponseManually);
router.get('/applications/:id/interview-prep', authMiddleware, application.getInterviewPrep);
router.post('/applications/auto-pipeline', authMiddleware, application.runAutoPipeline);

// ─── Chat ───
router.get('/chat/sessions', authMiddleware, chat.listSessions);
router.post('/chat/sessions', authMiddleware, chat.createSession);
router.get('/chat/sessions/:sessionId', authMiddleware, chat.getSession);
router.post('/chat/sessions/:sessionId/messages', authMiddleware, chat.sendMessage);

export default router;
