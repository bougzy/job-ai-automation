import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { chatOrchestrationService } from '../services/chat.orchestration.service';

export async function createSession(req: AuthRequest, res: Response) {
  const { contextType, cvId, jobId, applicationId } = req.body;
  const session = await chatOrchestrationService.createSession(
    req.userId!,
    contextType || 'general',
    { cvId, jobId, applicationId }
  );
  res.status(201).json({ session: { id: session._id, context: session.context } });
}

export async function sendMessage(req: AuthRequest, res: Response) {
  const { message } = req.body;
  if (!message) return res.status(400).json({ error: 'Message is required' });

  const result = await chatOrchestrationService.sendMessage(
    req.params.sessionId,
    req.userId!,
    message
  );

  res.json(result);
}

export async function getSession(req: AuthRequest, res: Response) {
  const session = await chatOrchestrationService.getSession(req.params.sessionId, req.userId!);
  // Filter out system messages from client response
  const messages = session.messages
    .filter(m => m.role !== 'system')
    .map(m => ({
      role: m.role,
      content: m.content,
      timestamp: m.timestamp,
      metadata: m.metadata,
    }));
  res.json({ session: { id: session._id, context: session.context, messages } });
}

export async function listSessions(req: AuthRequest, res: Response) {
  const sessions = await chatOrchestrationService.listSessions(req.userId!);
  res.json({ sessions });
}
