import { OpenAI } from 'openai';
import { config } from '../config';
import { IProfile } from '../models/Profile';
import { IJob } from '../models/Job';
import { logger } from '../utils/logger';

const openai = new OpenAI({ apiKey: config.openaiApiKey });

export class AIGenerationService {
  /**
   * Generate an ATS-optimized cover letter.
   * CRITICAL: Only use verified user data. Never invent.
   */
  async generateCoverLetter(profile: IProfile, job: IJob): Promise<string> {
    const profileObj = profile.toObject();
    const jobObj = job.toObject();

    const systemPrompt = `You are a professional cover letter writer specializing in ATS-optimized applications.

ABSOLUTE RULES:
1. ONLY reference skills, experience, and achievements that exist in the provided profile
2. NEVER invent accomplishments, metrics, or credentials
3. Adapt emphasis to match the job, but NEVER fabricate
4. Keep it concise: 3-4 paragraphs, under 400 words
5. Use a professional but confident tone
6. Include relevant keywords from the job posting naturally
7. Reference specific relevant experiences from the profile
8. Do NOT use overly generic phrases like "I am excited to apply"
9. Start with a strong, specific opening that shows domain knowledge

OUTPUT: Plain text only. No HTML, no markdown formatting.`;

    const response = await openai.chat.completions.create({
      model: config.openaiModel,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: `Write a cover letter for this application.

CANDIDATE PROFILE:
Name: ${profileObj.fullName}
Summary: ${profileObj.summary}
Key Skills: ${(profileObj.skills || []).map((s: any) => s.name).join(', ')}
Recent Experience:
${(profileObj.experience || []).slice(0, 3).map((e: any) =>
  `- ${e.title} at ${e.company} (${e.startDate} - ${e.current ? 'Present' : e.endDate})\n  ${e.bullets.slice(0, 3).join('\n  ')}`
).join('\n')}

TARGET JOB:
Title: ${jobObj.title}
Company: ${jobObj.company || 'the company'}
Description: ${jobObj.description?.substring(0, 1500)}
Required Skills: ${(jobObj.requiredSkills || []).join(', ')}
Key Responsibilities: ${(jobObj.responsibilities || []).slice(0, 5).join('; ')}`,
        },
      ],
      temperature: 0.4,
      max_tokens: 800,
    });

    const letter = response.choices[0]?.message?.content;
    if (!letter) throw new Error('AI returned empty cover letter');

    logger.info('Cover letter generated', { userId: profile.userId, jobTitle: jobObj.title });
    return letter.trim();
  }

  /**
   * Generate interview preparation materials based on the job and past response
   */
  async generateInterviewPrep(profile: IProfile, job: IJob): Promise<{
    likelyQuestions: string[];
    suggestedAnswers: Array<{ question: string; answer: string }>;
    keyTopics: string[];
    tips: string[];
  }> {
    const profileObj = profile.toObject();
    const jobObj = job.toObject();

    const response = await openai.chat.completions.create({
      model: config.openaiModel,
      messages: [
        {
          role: 'system',
          content: `You are an interview preparation coach. Generate preparation materials based on the candidate's ACTUAL profile and the specific job. Only reference real skills and experiences from the profile.

Output valid JSON:
{
  "likelyQuestions": ["string - 10 likely interview questions"],
  "suggestedAnswers": [{"question": "string", "answer": "string using REAL profile data only"}],
  "keyTopics": ["string - topics to study"],
  "tips": ["string - specific tips for this interview"]
}`,
        },
        {
          role: 'user',
          content: `Prepare interview materials.

Profile: ${JSON.stringify({
            summary: profileObj.summary,
            skills: (profileObj.skills || []).map((s: any) => s.name),
            experience: (profileObj.experience || []).slice(0, 3).map((e: any) => ({
              title: e.title,
              company: e.company,
              bullets: e.bullets.slice(0, 3),
            })),
          })}

Job: ${JSON.stringify({
            title: jobObj.title,
            company: jobObj.company,
            requiredSkills: jobObj.requiredSkills,
            requirements: (jobObj.requirements || []).slice(0, 5),
          })}`,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.5,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('AI returned empty interview prep');

    return JSON.parse(content);
  }

  /**
   * Classify a response email as positive/negative/interview/rejection
   */
  async classifyResponse(emailText: string): Promise<{
    type: 'positive' | 'negative' | 'interview' | 'offer' | 'rejection';
    confidence: number;
    summary: string;
    suggestedAction: string;
    interviewDate?: string;
  }> {
    const response = await openai.chat.completions.create({
      model: config.openaiModel,
      messages: [
        {
          role: 'system',
          content: `Classify this job application response. Output JSON:
{
  "type": "positive|negative|interview|offer|rejection",
  "confidence": 0.0-1.0,
  "summary": "brief summary of the response",
  "suggestedAction": "what the candidate should do next",
  "interviewDate": "ISO date if interview scheduled, null otherwise"
}

Classification guide:
- "interview": Invitation to interview or next step
- "offer": Job offer or verbal offer
- "positive": Positive response but not yet interview/offer (e.g., "shortlisted")
- "rejection": Clear rejection
- "negative": Soft rejection or non-response indicators`,
        },
        { role: 'user', content: `Classify this response:\n\n${emailText}` },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.1,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('AI returned empty classification');

    return JSON.parse(content);
  }

  /**
   * Generate a professional summary from profile data
   */
  async generateSummary(profile: IProfile, targetRole?: string): Promise<string> {
    const profileObj = profile.toObject();
    const totalYears = this.estimateYears(profileObj.experience || []);

    const response = await openai.chat.completions.create({
      model: config.openaiModel,
      messages: [
        {
          role: 'system',
          content: `Write a 2-3 sentence professional summary for a CV. ONLY use facts from the provided profile. Be concise, specific, and ATS-friendly. No flowery language.`,
        },
        {
          role: 'user',
          content: `Profile:
Years of experience: ~${totalYears}
Skills: ${(profileObj.skills || []).map((s: any) => s.name).join(', ')}
Most recent role: ${profileObj.experience?.[0]?.title || 'N/A'} at ${profileObj.experience?.[0]?.company || 'N/A'}
${targetRole ? `Target role: ${targetRole}` : ''}`,
        },
      ],
      temperature: 0.3,
      max_tokens: 200,
    });

    return response.choices[0]?.message?.content?.trim() || '';
  }

  private estimateYears(experience: any[]): number {
    let months = 0;
    for (const exp of experience) {
      if (!exp.startDate) continue;
      const start = new Date(exp.startDate);
      const end = exp.current ? new Date() : new Date(exp.endDate || Date.now());
      months += Math.max(0, (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth());
    }
    return Math.round(months / 12);
  }
}

export const aiGenerationService = new AIGenerationService();
