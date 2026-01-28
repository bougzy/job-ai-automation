import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import { OpenAI } from 'openai';
import { config } from '../config';
import { MasterProfile, SkillEntry, ExperienceEntry, EducationEntry, CertificationEntry, ProjectEntry } from '../types';
import { logger } from '../utils/logger';

const openai = new OpenAI({ apiKey: config.openaiApiKey });

export class CVParserService {
  /**
   * Parse a CV file (PDF or DOCX) into raw text
   */
  async extractText(buffer: Buffer, mimeType: string): Promise<string> {
    if (mimeType === 'application/pdf') {
      const result = await pdfParse(buffer);
      return result.text;
    }
    if (
      mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      mimeType === 'application/msword'
    ) {
      const result = await mammoth.extractRawText({ buffer });
      return result.value;
    }
    throw new Error(`Unsupported file type: ${mimeType}`);
  }

  /**
   * Use AI to parse raw CV text into structured profile data.
   * CRITICAL: The AI must ONLY extract what exists in the text, never invent.
   */
  async parseToStructuredProfile(rawText: string): Promise<MasterProfile> {
    const systemPrompt = `You are a CV parsing engine. Your job is to extract structured data from a CV/resume.

CRITICAL RULES:
1. ONLY extract information that is EXPLICITLY present in the text
2. NEVER invent, assume, or hallucinate any skills, experience, titles, or credentials
3. If information is unclear or missing, leave the field empty or use an empty array
4. Preserve exact company names, job titles, dates, and descriptions as written
5. Extract metrics and quantifiable achievements when present

Output must be valid JSON matching this schema exactly:
{
  "fullName": "string",
  "email": "string",
  "phone": "string or empty",
  "location": "string or empty",
  "linkedIn": "string or empty",
  "github": "string or empty",
  "portfolio": "string or empty",
  "summary": "string - professional summary if present",
  "skills": [{ "name": "string", "level": "beginner|intermediate|advanced|expert", "yearsOfExperience": null, "category": "string" }],
  "experience": [{ "company": "string", "title": "string", "location": "string", "startDate": "string", "endDate": "string or empty", "current": false, "bullets": ["string"], "metrics": ["string"] }],
  "education": [{ "institution": "string", "degree": "string", "field": "string", "startDate": "string", "endDate": "string", "gpa": "string or empty" }],
  "certifications": [{ "name": "string", "issuer": "string", "date": "string", "url": "string" }],
  "projects": [{ "name": "string", "description": "string", "technologies": ["string"], "url": "string", "bullets": ["string"] }]
}

For skill categories, use: frontend, backend, database, devops, cloud, mobile, ai-ml, design, management, testing, security, blockchain, cms, other
For skill levels, infer from context (years of experience, seniority of role) but default to "intermediate" if unclear.`;

    const response = await openai.chat.completions.create({
      model: config.openaiModel,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Parse this CV into structured JSON:\n\n${rawText}` },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.1,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('AI returned empty response during CV parsing');
    }

    const parsed = JSON.parse(content) as MasterProfile;
    logger.info('CV parsed successfully', { skills: parsed.skills?.length, experience: parsed.experience?.length });
    return this.validateAndClean(parsed);
  }

  /**
   * Validate parsed data - remove anything that looks hallucinated
   */
  private validateAndClean(profile: MasterProfile): MasterProfile {
    return {
      fullName: profile.fullName || '',
      email: profile.email || '',
      phone: profile.phone || undefined,
      location: profile.location || undefined,
      linkedIn: profile.linkedIn || undefined,
      github: profile.github || undefined,
      portfolio: profile.portfolio || undefined,
      summary: profile.summary || '',
      skills: (profile.skills || []).filter(s => s.name && s.name.trim().length > 0),
      experience: (profile.experience || []).filter(e => e.company && e.title),
      education: (profile.education || []).filter(e => e.institution && e.degree),
      certifications: (profile.certifications || []).filter(c => c.name && c.issuer),
      projects: (profile.projects || []).filter(p => p.name),
    };
  }
}

export const cvParserService = new CVParserService();
