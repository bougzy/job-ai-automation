import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { profileService } from '../services/profile.service';

export async function getProfile(req: AuthRequest, res: Response) {
  const profile = await profileService.getByUserId(req.userId!);
  res.json({ profile });
}

export async function uploadCV(req: AuthRequest, res: Response) {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const profile = await profileService.createFromCV(
    req.userId!,
    req.file.buffer,
    req.file.mimetype
  );

  res.json({
    message: 'CV parsed and profile created/updated',
    profile,
  });
}

export async function updateProfile(req: AuthRequest, res: Response) {
  const profile = await profileService.update(req.userId!, req.body);
  res.json({ profile });
}

export async function updatePreferences(req: AuthRequest, res: Response) {
  const profile = await profileService.updatePreferences(req.userId!, req.body);
  res.json({ profile });
}

export async function addSkill(req: AuthRequest, res: Response) {
  const profile = await profileService.addSkill(req.userId!, req.body);
  res.json({ profile });
}

export async function removeSkill(req: AuthRequest, res: Response) {
  const { skillName } = req.params;
  const profile = await profileService.removeSkill(req.userId!, skillName);
  res.json({ profile });
}
