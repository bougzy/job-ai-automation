import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { cvOptimizerService } from '../services/cv.optimizer.service';
import { pdfGeneratorService } from '../services/pdf.generator.service';
import { atsValidationService } from '../services/ats.validation.service';
import { pdfGenerationQueue } from '../queues';

export async function listCVs(req: AuthRequest, res: Response) {
  const cvs = await cvOptimizerService.getUserCVs(req.userId!);
  res.json({ cvs });
}

export async function getCV(req: AuthRequest, res: Response) {
  const cv = await cvOptimizerService.getCVById(req.params.id, req.userId!);
  res.json({ cv });
}

export async function createMasterCV(req: AuthRequest, res: Response) {
  const cv = await cvOptimizerService.createMasterCV(req.userId!);
  res.status(201).json({ cv });
}

export async function createJobSpecificCV(req: AuthRequest, res: Response) {
  const { masterCvId, job } = req.body;
  if (!masterCvId || !job) {
    return res.status(400).json({ error: 'masterCvId and job data required' });
  }
  const cv = await cvOptimizerService.createJobSpecificCV(req.userId!, masterCvId, job);
  res.status(201).json({ cv });
}

export async function updateCV(req: AuthRequest, res: Response) {
  const cv = await cvOptimizerService.updateStructuredData(req.params.id, req.userId!, req.body);
  res.json({ cv });
}

export async function updateCVFromPrompt(req: AuthRequest, res: Response) {
  const { instructions } = req.body;
  if (!instructions) {
    return res.status(400).json({ error: 'Instructions required' });
  }
  const cv = await cvOptimizerService.updateCVFromInstructions(req.params.id, req.userId!, instructions);
  res.json({ cv });
}

export async function validateCV(req: AuthRequest, res: Response) {
  const cv = await cvOptimizerService.getCVById(req.params.id, req.userId!);
  const keywords = req.body.keywords || [];
  const score = atsValidationService.validate(cv.structuredData as any, keywords);
  res.json({ score });
}

export async function generatePDF(req: AuthRequest, res: Response) {
  const pdfBuffer = await pdfGeneratorService.generatePDF(req.params.id, req.userId!);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="cv-${req.params.id}.pdf"`);
  res.send(pdfBuffer);
}

export async function previewHTML(req: AuthRequest, res: Response) {
  const cv = await cvOptimizerService.getCVById(req.params.id, req.userId!);
  const html = pdfGeneratorService.generateHTML(cv.structuredData as any, cv.template);
  res.setHeader('Content-Type', 'text/html');
  res.send(html);
}
