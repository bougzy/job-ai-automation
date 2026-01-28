import mongoose, { Schema, Document } from 'mongoose';

export interface IApplication extends Document {
  userId: mongoose.Types.ObjectId;
  jobId: mongoose.Types.ObjectId;
  cvId: mongoose.Types.ObjectId;
  coverLetter?: string;
  coverLetterId?: string;
  atsScore: number;
  jobFitScore: number;
  status: string;
  mode: string;
  batchId?: string;
  platform?: string;
  appliedAt?: Date;
  failureReason?: string;
  responseType: string;
  responseDate?: Date;
  responseDetails?: string;
  responseRawText?: string;
  interviewDate?: Date;
  auditLog: Array<{
    timestamp: Date;
    action: string;
    details: string;
    agent?: string;
    metadata?: Record<string, any>;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const AuditEntrySchema = new Schema({
  timestamp: { type: Date, default: Date.now },
  action: { type: String, required: true },
  details: { type: String, required: true },
  agent: String,
  metadata: Schema.Types.Mixed,
}, { _id: false });

const ApplicationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    jobId: { type: Schema.Types.ObjectId, ref: 'Job', required: true },
    cvId: { type: Schema.Types.ObjectId, ref: 'CV', required: true },
    coverLetter: String,
    coverLetterId: String,
    atsScore: { type: Number, required: true },
    jobFitScore: { type: Number, required: true },
    status: {
      type: String,
      enum: ['queued', 'in_progress', 'paused_captcha', 'paused_mfa', 'submitted', 'failed', 'skipped', 'manual_required'],
      default: 'queued',
    },
    mode: {
      type: String,
      enum: ['manual', 'assisted', 'automatic'],
      default: 'manual',
    },
    batchId: String,
    platform: String,
    appliedAt: Date,
    failureReason: String,
    responseType: {
      type: String,
      enum: ['none', 'positive', 'negative', 'interview', 'offer', 'rejection'],
      default: 'none',
    },
    responseDate: Date,
    responseDetails: String,
    responseRawText: String,
    interviewDate: Date,
    auditLog: [AuditEntrySchema],
  },
  { timestamps: true }
);

ApplicationSchema.index({ userId: 1, status: 1 });
ApplicationSchema.index({ userId: 1, createdAt: -1 });
ApplicationSchema.index({ batchId: 1 });
ApplicationSchema.index({ userId: 1, jobId: 1 }, { unique: true });

export const Application = mongoose.model<IApplication>('Application', ApplicationSchema);
