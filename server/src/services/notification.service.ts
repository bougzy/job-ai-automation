import nodemailer from 'nodemailer';
import { config } from '../config';
import { User } from '../models/User';
import { NotificationPayload } from '../types';
import { logger } from '../utils/logger';

const transporter = nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  secure: config.smtp.secure,
  auth: {
    user: config.smtp.user,
    pass: config.smtp.pass,
  },
});

export class NotificationService {
  /**
   * Send an email notification to a user
   */
  async notify(payload: NotificationPayload): Promise<void> {
    const user = await User.findById(payload.userId);
    if (!user) return;

    const targetEmail = user.notificationEmail || user.email;

    // Check user notification preferences
    if (payload.type === 'application_sent' && !user.settings.notifyOnApplication) return;
    if (payload.type === 'response_received' && !user.settings.notifyOnResponse) return;
    if (payload.type === 'job_found' && !user.settings.notifyOnJobMatch) return;

    try {
      await transporter.sendMail({
        from: config.smtp.from,
        to: targetEmail,
        subject: `[JobAI] ${payload.title}`,
        html: this.buildEmailHtml(payload),
      });
      logger.info('Notification sent', { userId: payload.userId, type: payload.type, to: targetEmail });
    } catch (error) {
      logger.error('Failed to send notification', { error, userId: payload.userId });
    }
  }

  /**
   * Send batch completion summary
   */
  async notifyBatchComplete(
    userId: string,
    batchId: string,
    stats: { total: number; submitted: number; failed: number; skipped: number }
  ): Promise<void> {
    await this.notify({
      userId,
      type: 'batch_complete',
      title: `Batch Application Complete: ${stats.submitted}/${stats.total} submitted`,
      body: `Your batch application (${batchId}) has completed.\n\n` +
        `- Submitted: ${stats.submitted}\n` +
        `- Failed: ${stats.failed}\n` +
        `- Skipped: ${stats.skipped}\n\n` +
        `Log into your dashboard to review the results.`,
      data: { batchId, stats },
    });
  }

  /**
   * Send positive response notification with interview prep suggestion
   */
  async notifyPositiveResponse(
    userId: string,
    jobTitle: string,
    company: string,
    responseType: string,
    summary: string
  ): Promise<void> {
    await this.notify({
      userId,
      type: 'response_received',
      title: `${responseType === 'interview' ? '🎉 Interview Invitation' : 'Positive Response'}: ${jobTitle} at ${company}`,
      body: `Great news! You received a ${responseType} response for ${jobTitle} at ${company}.\n\n${summary}\n\nLog into your dashboard to prepare for this opportunity.`,
      data: { jobTitle, company, responseType },
    });
  }

  /**
   * Send job match notification
   */
  async notifyJobMatch(
    userId: string,
    jobs: Array<{ title: string; company: string; fitScore: number }>
  ): Promise<void> {
    const jobList = jobs.map(j => `- ${j.title} at ${j.company} (${j.fitScore}% match)`).join('\n');

    await this.notify({
      userId,
      type: 'job_found',
      title: `${jobs.length} New Job${jobs.length > 1 ? 's' : ''} Matching Your Profile`,
      body: `We found new jobs matching your preferences:\n\n${jobList}\n\nLog into your dashboard to review and apply.`,
      data: { jobCount: jobs.length },
    });
  }

  private buildEmailHtml(payload: NotificationPayload): string {
    return `<!DOCTYPE html>
<html>
<head><style>
  body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; }
  .header { background: #1a1a2e; color: white; padding: 20px; text-align: center; }
  .content { padding: 20px; background: #f9f9f9; }
  .footer { padding: 15px; text-align: center; font-size: 12px; color: #666; }
  .btn { display: inline-block; padding: 10px 24px; background: #4361ee; color: white; text-decoration: none; border-radius: 5px; margin-top: 15px; }
</style></head>
<body>
  <div class="header">
    <h2>JobAI Automation</h2>
  </div>
  <div class="content">
    <h3>${payload.title}</h3>
    <p>${payload.body.replace(/\n/g, '<br>')}</p>
    <a href="${process.env.APP_URL || 'http://localhost:5173'}/dashboard" class="btn">View Dashboard</a>
  </div>
  <div class="footer">
    <p>You're receiving this because you have notifications enabled. Manage preferences in your settings.</p>
  </div>
</body>
</html>`;
  }
}

export const notificationService = new NotificationService();
