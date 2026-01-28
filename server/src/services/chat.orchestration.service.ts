import { OpenAI } from 'openai';
import { config } from '../config';
import { ChatSession, IChatSession } from '../models/ChatSession';
import { Profile } from '../models/Profile';
import { CV } from '../models/CV';
import { Job } from '../models/Job';
import { cvOptimizerService } from './cv.optimizer.service';
import { aiGenerationService } from './ai.generation.service';
import { NotFoundError } from '../utils/errors';
import { logger } from '../utils/logger';

const openai = new OpenAI({ apiKey: config.openaiApiKey });

const SYSTEM_RULES = `You are an AI career assistant embedded in a job application platform. You help users refine their CVs, prepare for interviews, and optimize their job search.

ABSOLUTE CONSTRAINTS:
1. You CANNOT break ATS compliance rules (no tables, no graphics, no multi-column layouts)
2. You CANNOT invent experience, skills, titles, or credentials for the user
3. You CAN help rephrase, reorganize, emphasize, or de-emphasize existing information
4. You CAN suggest adding skills the USER claims to have (when they tell you)
5. You CAN adjust tone, style, and emphasis
6. You MUST explain your reasoning when making changes
7. You MUST refuse requests that would make the CV dishonest

When the user asks to modify their CV:
- Describe what changes you'll make
- Make the changes
- Explain why those changes improve their prospects

When the user asks about a job:
- Analyze the fit based on their real profile
- Suggest genuine improvements they could make
- Be honest about gaps

Available actions you can recommend:
- MODIFY_CV: Request CV modifications
- GENERATE_COVER_LETTER: Generate a cover letter
- PREPARE_INTERVIEW: Generate interview prep
- UPDATE_PROFILE: Suggest profile updates
- NONE: Just provide information/advice`;

export class ChatOrchestrationService {
  /**
   * Create a new chat session
   */
  async createSession(
    userId: string,
    contextType: 'cv_refinement' | 'job_discussion' | 'interview_prep' | 'general',
    contextIds?: { cvId?: string; jobId?: string; applicationId?: string }
  ): Promise<IChatSession> {
    // Build context-aware system message
    let contextContent = '';

    if (contextIds?.cvId) {
      const cv = await CV.findById(contextIds.cvId);
      if (cv) {
        contextContent += `\n\nCURRENT CV (${cv.name}):\n${JSON.stringify(cv.structuredData, null, 2)}`;
        if (cv.atsScore) {
          contextContent += `\nATS Score: ${cv.atsScore.overall}/100`;
          if (cv.atsScore.issues?.length > 0) {
            contextContent += `\nIssues: ${cv.atsScore.issues.map(i => i.message).join('; ')}`;
          }
        }
      }
    }

    if (contextIds?.jobId) {
      const job = await Job.findById(contextIds.jobId);
      if (job) {
        contextContent += `\n\nTARGET JOB:\nTitle: ${job.title}\nCompany: ${job.company || 'Unknown'}\nRequired Skills: ${job.requiredSkills.join(', ')}\nDescription: ${job.description?.substring(0, 1000)}`;
      }
    }

    const profile = await Profile.findOne({ userId });
    if (profile) {
      contextContent += `\n\nUSER PROFILE SUMMARY:\nName: ${profile.fullName}\nSkills: ${(profile.toObject().skills || []).map((s: any) => s.name).join(', ')}\nExperience: ${(profile.toObject().experience || []).map((e: any) => `${e.title} at ${e.company}`).join(', ')}`;
    }

    const session = new ChatSession({
      userId,
      context: {
        type: contextType,
        cvId: contextIds?.cvId,
        jobId: contextIds?.jobId,
        applicationId: contextIds?.applicationId,
      },
      messages: [
        {
          role: 'system',
          content: SYSTEM_RULES + contextContent,
          timestamp: new Date(),
        },
      ],
      active: true,
    });

    await session.save();
    return session;
  }

  /**
   * Send a message in a chat session and get AI response
   */
  async sendMessage(
    sessionId: string,
    userId: string,
    userMessage: string
  ): Promise<{ reply: string; action?: string; updatedCvId?: string }> {
    const session = await ChatSession.findById(sessionId);
    if (!session || session.userId.toString() !== userId) throw new NotFoundError('Chat session');

    // Add user message
    session.messages.push({
      role: 'user',
      content: userMessage,
      timestamp: new Date(),
    });

    // Build messages for AI
    const messages = session.messages.map(m => ({
      role: m.role as 'system' | 'user' | 'assistant',
      content: m.content,
    }));

    const response = await openai.chat.completions.create({
      model: config.openaiModel,
      messages,
      temperature: 0.4,
      max_tokens: 1500,
    });

    const aiReply = response.choices[0]?.message?.content || 'I apologize, I was unable to generate a response.';

    // Detect action requests in the response
    let action: string | undefined;
    let updatedCvId: string | undefined;

    if (aiReply.includes('MODIFY_CV') || this.isModificationRequest(userMessage)) {
      // If the user wants CV changes and we have a CV context
      if (session.context.cvId) {
        try {
          const updatedCv = await cvOptimizerService.updateCVFromInstructions(
            session.context.cvId.toString(),
            userId,
            userMessage
          );
          updatedCvId = updatedCv._id.toString();
          action = 'cv_modified';
        } catch (err) {
          logger.error('Failed to modify CV from chat', { error: err });
        }
      }
    }

    // Add assistant response
    session.messages.push({
      role: 'assistant',
      content: aiReply,
      timestamp: new Date(),
      metadata: {
        action,
        artifactId: updatedCvId,
      },
    });

    await session.save();

    return { reply: aiReply, action, updatedCvId };
  }

  /**
   * Get chat history for a session
   */
  async getSession(sessionId: string, userId: string): Promise<IChatSession> {
    const session = await ChatSession.findById(sessionId);
    if (!session || session.userId.toString() !== userId) throw new NotFoundError('Chat session');
    return session;
  }

  /**
   * List user's chat sessions
   */
  async listSessions(userId: string): Promise<IChatSession[]> {
    return ChatSession.find({ userId, active: true })
      .sort({ updatedAt: -1 })
      .select('-messages');
  }

  private isModificationRequest(message: string): boolean {
    const modKeywords = [
      'add', 'remove', 'change', 'update', 'modify', 'edit',
      'rewrite', 'rephrase', 'include', 'delete', 'replace',
      'put', 'insert', 'move', 'swap', 'adjust', 'tweak',
    ];
    const lower = message.toLowerCase();
    return modKeywords.some(k => lower.includes(k));
  }
}

export const chatOrchestrationService = new ChatOrchestrationService();
