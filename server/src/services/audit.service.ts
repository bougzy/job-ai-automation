import { Application } from '../models/Application';
import { AuditEntry } from '../types';
import { logger } from '../utils/logger';

export class AuditService {
  /**
   * Add an audit entry to an application record
   */
  async log(
    applicationId: string,
    action: string,
    details: string,
    agent?: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    const entry: AuditEntry = {
      timestamp: new Date(),
      action,
      details,
      agent,
      metadata,
    };

    await Application.findByIdAndUpdate(applicationId, {
      $push: { auditLog: entry },
    });

    logger.info('Audit log entry', { applicationId, action, agent });
  }

  /**
   * Get full audit trail for an application
   */
  async getTrail(applicationId: string): Promise<AuditEntry[]> {
    const app = await Application.findById(applicationId).select('auditLog');
    return app?.auditLog || [];
  }

  /**
   * Get audit entries for a user across all applications
   */
  async getUserAuditLog(userId: string, limit: number = 100): Promise<Array<{
    applicationId: string;
    jobTitle: string;
    entries: AuditEntry[];
  }>> {
    const apps = await Application.find({ userId })
      .sort({ updatedAt: -1 })
      .limit(limit)
      .populate('jobId', 'title company')
      .select('auditLog jobId');

    return apps.map(app => ({
      applicationId: app._id.toString(),
      jobTitle: (app as any).jobId?.title || 'Unknown',
      entries: app.auditLog,
    }));
  }

  /**
   * Log a system-level event (not tied to a specific application)
   */
  logSystem(action: string, details: string, metadata?: Record<string, any>): void {
    logger.info('System audit event', { action, details, ...metadata });
  }
}

export const auditService = new AuditService();
