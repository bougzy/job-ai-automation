import { OpenAI } from 'openai';
import { config } from '../config';
import { CV, ICV } from '../models/CV';
import { Profile } from '../models/Profile';
import { atsValidationService } from './ats.validation.service';
import { StructuredCV, ParsedJob, ATSScore } from '../types';
import { NotFoundError } from '../utils/errors';
import { logger } from '../utils/logger';

const openai = new OpenAI({ apiKey: config.openaiApiKey });

export class CVOptimizerService {
  /**
   * Create a master CV from the user's profile
   */
  async createMasterCV(userId: string): Promise<ICV> {
    const profile = await Profile.findOne({ userId });
    if (!profile) throw new NotFoundError('Profile');

    const profileData = profile.toObject() as any;
    const structuredData = {
      contactInfo: {
        fullName: profileData.fullName,
        email: profileData.email,
        phone: profileData.phone,
        location: profileData.location,
        linkedIn: profileData.linkedIn,
        github: profileData.github,
        portfolio: profileData.portfolio,
      },
      summary: profileData.summary,
      skills: profileData.skills || [],
      experience: profileData.experience || [],
      education: profileData.education || [],
      certifications: profileData.certifications || [],
      projects: profileData.projects || [],
      template: 'classic',
    } as StructuredCV;

    const atsScore = atsValidationService.validate(structuredData);

    const cv = new CV({
      userId,
      profileId: profile._id,
      name: 'Master CV',
      type: 'master',
      structuredData,
      template: 'classic',
      atsScore,
      version: 1,
      generatedBy: 'system',
    });

    await cv.save();
    logger.info('Master CV created', { userId, atsScore: atsScore.overall });
    return cv;
  }

  /**
   * Create a job-specific CV optimized for a particular job posting.
   * CRITICAL: Only reorganize, emphasize, and reword existing data. NEVER invent.
   */
  async createJobSpecificCV(userId: string, masterCvId: string, job: ParsedJob): Promise<ICV> {
    const masterCv = await CV.findById(masterCvId);
    if (!masterCv) throw new NotFoundError('Master CV');
    if (masterCv.userId.toString() !== userId) throw new NotFoundError('CV');

    const masterData = masterCv.structuredData;

    const systemPrompt = `You are an ATS CV optimization engine. You optimize CVs for specific job postings.

ABSOLUTE RULES:
1. You may ONLY use skills, experience, titles, companies, and credentials that exist in the source CV
2. You MUST NOT invent, fabricate, or hallucinate any information
3. You may reorder sections for relevance
4. You may rephrase bullet points for better keyword match (using only truthful claims)
5. You may adjust the professional summary to align with the target role
6. You may emphasize relevant skills and de-emphasize less relevant ones
7. Keep all dates, company names, and job titles EXACTLY as they are
8. Ensure metrics and quantifiable achievements are preserved
9. Output MUST be valid JSON matching the input structure exactly

ATS FORMATTING RULES:
- Standard section headings only
- No special characters or formatting
- Consistent date formats
- Skills as comma-separated list by category`;

    const response = await openai.chat.completions.create({
      model: config.openaiModel,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: `Optimize this CV for the following job posting.

TARGET JOB:
Title: ${job.title}
Company: ${job.company || 'Not specified'}
Required Skills: ${job.requiredSkills.join(', ')}
Preferred Skills: ${job.preferredSkills.join(', ')}
Keywords: ${job.keywords.join(', ')}
Description: ${job.description.substring(0, 2000)}

SOURCE CV (JSON):
${JSON.stringify(masterData, null, 2)}

Return the optimized CV as JSON with the same structure. Only modify summary, skill ordering, bullet point wording, and section ordering. Do NOT change company names, job titles, dates, or credentials.`,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('AI returned empty response during CV optimization');

    const optimizedData = JSON.parse(content) as StructuredCV;

    // Verify no hallucination: check that all companies and titles still match
    this.verifyNoHallucination(masterData, optimizedData);

    const atsScore = atsValidationService.validate(optimizedData, job.keywords);

    const cv = new CV({
      userId,
      profileId: masterCv.profileId,
      name: `CV for ${job.title}${job.company ? ' at ' + job.company : ''}`,
      type: 'job_specific',
      targetRole: job.title,
      structuredData: optimizedData,
      template: masterCv.template,
      atsScore,
      version: 1,
      parentCvId: masterCv._id,
      generatedBy: 'ai',
      aiPromptUsed: `Optimized for: ${job.title} - ${job.requiredSkills.join(', ')}`,
    });

    await cv.save();
    logger.info('Job-specific CV created', { userId, jobTitle: job.title, atsScore: atsScore.overall });
    return cv;
  }

  /**
   * Update a CV based on user instructions (from chat)
   */
  async updateCVFromInstructions(cvId: string, userId: string, instructions: string): Promise<ICV> {
    const cv = await CV.findById(cvId);
    if (!cv || cv.userId.toString() !== userId) throw new NotFoundError('CV');

    const systemPrompt = `You are a CV editing assistant. Apply the user's requested changes to the CV.

RULES:
1. Only make changes the user explicitly requested
2. NEVER invent new experience, skills, or credentials
3. You may add text, remove text, reword, or reorganize as requested
4. If the user asks to add a skill they don't have, ADD it (they're telling you they have it)
5. If the user asks to remove something, remove it
6. Keep ATS-compliant formatting
7. Output the complete updated CV as JSON with the same structure`;

    const response = await openai.chat.completions.create({
      model: config.openaiModel,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: `Current CV (JSON):\n${JSON.stringify(cv.structuredData, null, 2)}\n\nUser instructions: ${instructions}`,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('AI returned empty response');

    const updatedData = JSON.parse(content);
    cv.structuredData = updatedData;
    cv.version += 1;
    cv.atsScore = atsValidationService.validate(updatedData as StructuredCV);
    await cv.save();

    logger.info('CV updated from instructions', { cvId, userId });
    return cv;
  }

  /**
   * Verify the AI didn't hallucinate new companies, titles, or credentials
   */
  private verifyNoHallucination(original: any, optimized: any): void {
    const origCompanies = new Set((original.experience || []).map((e: any) => e.company?.toLowerCase()));
    const optCompanies = (optimized.experience || []).map((e: any) => e.company?.toLowerCase());

    for (const company of optCompanies) {
      if (!origCompanies.has(company)) {
        logger.warn('Hallucination detected: new company added', { company });
        throw new Error(`AI hallucination detected: invented company "${company}". Optimization rejected.`);
      }
    }

    const origTitles = new Set((original.experience || []).map((e: any) => e.title?.toLowerCase()));
    const optTitles = (optimized.experience || []).map((e: any) => e.title?.toLowerCase());

    for (const title of optTitles) {
      if (!origTitles.has(title)) {
        logger.warn('Hallucination detected: new title added', { title });
        throw new Error(`AI hallucination detected: invented title "${title}". Optimization rejected.`);
      }
    }
  }

  /**
   * Get all CVs for a user
   */
  async getUserCVs(userId: string): Promise<ICV[]> {
    return CV.find({ userId }).sort({ createdAt: -1 }).select('-pdfBuffer');
  }

  /**
   * Get a single CV
   */
  async getCVById(cvId: string, userId: string): Promise<ICV> {
    const cv = await CV.findById(cvId);
    if (!cv || cv.userId.toString() !== userId) throw new NotFoundError('CV');
    return cv;
  }

  /**
   * Directly update structured CV data (manual edits from the UI)
   */
  async updateStructuredData(cvId: string, userId: string, updates: Partial<StructuredCV>): Promise<ICV> {
    const cv = await CV.findById(cvId);
    if (!cv || cv.userId.toString() !== userId) throw new NotFoundError('CV');

    const currentData = cv.structuredData;
    const mergedData = { ...currentData, ...updates };
    cv.structuredData = mergedData as any;
    cv.version += 1;
    cv.atsScore = atsValidationService.validate(mergedData as StructuredCV);
    await cv.save();

    return cv;
  }
}

export const cvOptimizerService = new CVOptimizerService();
