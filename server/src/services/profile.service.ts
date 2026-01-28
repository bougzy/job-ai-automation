import { Profile, IProfile } from '../models/Profile';
import { User } from '../models/User';
import { cvParserService } from './cv.parser.service';
import { MasterProfile, JobPreferences } from '../types';
import { NotFoundError, ValidationError } from '../utils/errors';
import { logger } from '../utils/logger';

export class ProfileService {
  async createFromCV(userId: string, fileBuffer: Buffer, mimeType: string): Promise<IProfile> {
    const rawText = await cvParserService.extractText(fileBuffer, mimeType);
    const parsed = await cvParserService.parseToStructuredProfile(rawText);

    const user = await User.findById(userId);
    if (!user) throw new NotFoundError('User');

    const existing = await Profile.findOne({ userId });
    if (existing) {
      // Update existing profile with new parsed data
      Object.assign(existing, {
        ...parsed,
        rawCvText: rawText,
      });
      await existing.save();
      logger.info('Profile updated from CV upload', { userId });
      return existing;
    }

    const profile = new Profile({
      userId,
      ...parsed,
      rawCvText: rawText,
    });
    await profile.save();
    logger.info('Profile created from CV upload', { userId });
    return profile;
  }

  async createManual(userId: string, data: Partial<MasterProfile>): Promise<IProfile> {
    const user = await User.findById(userId);
    if (!user) throw new NotFoundError('User');

    const existing = await Profile.findOne({ userId });
    if (existing) {
      throw new ValidationError('Profile already exists. Use update instead.');
    }

    const profile = new Profile({
      userId,
      fullName: data.fullName || user.fullName,
      email: data.email || user.email,
      ...data,
    });
    await profile.save();
    return profile;
  }

  async getByUserId(userId: string): Promise<IProfile> {
    const profile = await Profile.findOne({ userId });
    if (!profile) throw new NotFoundError('Profile');
    return profile;
  }

  async update(userId: string, updates: Partial<MasterProfile>): Promise<IProfile> {
    const profile = await Profile.findOne({ userId });
    if (!profile) throw new NotFoundError('Profile');

    // Merge updates carefully
    if (updates.skills) profile.set('skills', updates.skills);
    if (updates.experience) profile.set('experience', updates.experience);
    if (updates.education) profile.set('education', updates.education);
    if (updates.certifications) profile.set('certifications', updates.certifications);
    if (updates.projects) profile.set('projects', updates.projects);
    if (updates.summary !== undefined) profile.summary = updates.summary;
    if (updates.fullName) profile.fullName = updates.fullName;
    if (updates.email) profile.email = updates.email;
    if (updates.phone !== undefined) profile.phone = updates.phone;
    if (updates.location !== undefined) profile.location = updates.location;
    if (updates.linkedIn !== undefined) profile.linkedIn = updates.linkedIn;
    if (updates.github !== undefined) profile.github = updates.github;
    if (updates.portfolio !== undefined) profile.portfolio = updates.portfolio;

    await profile.save();
    logger.info('Profile updated', { userId });
    return profile;
  }

  async updatePreferences(userId: string, preferences: Partial<JobPreferences>): Promise<IProfile> {
    const profile = await Profile.findOne({ userId });
    if (!profile) throw new NotFoundError('Profile');

    profile.set('preferences', { ...profile.toObject().preferences, ...preferences });
    await profile.save();
    logger.info('Job preferences updated', { userId });
    return profile;
  }

  async addSkill(userId: string, skill: { name: string; level: string; category: string; yearsOfExperience?: number }): Promise<IProfile> {
    const profile = await Profile.findOne({ userId });
    if (!profile) throw new NotFoundError('Profile');

    const skills = profile.toObject().skills || [];
    const existingIdx = skills.findIndex((s: any) => s.name.toLowerCase() === skill.name.toLowerCase());
    if (existingIdx >= 0) {
      skills[existingIdx] = { ...skills[existingIdx], ...skill };
    } else {
      skills.push(skill as any);
    }
    profile.set('skills', skills);
    await profile.save();
    return profile;
  }

  async removeSkill(userId: string, skillName: string): Promise<IProfile> {
    const profile = await Profile.findOne({ userId });
    if (!profile) throw new NotFoundError('Profile');

    const skills = (profile.toObject().skills || []).filter(
      (s: any) => s.name.toLowerCase() !== skillName.toLowerCase()
    );
    profile.set('skills', skills);
    await profile.save();
    return profile;
  }
}

export const profileService = new ProfileService();
