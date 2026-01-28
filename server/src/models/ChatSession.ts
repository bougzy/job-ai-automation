import mongoose, { Schema, Document } from 'mongoose';

export interface IChatSession extends Document {
  userId: mongoose.Types.ObjectId;
  context: {
    type: 'cv_refinement' | 'job_discussion' | 'interview_prep' | 'general';
    cvId?: mongoose.Types.ObjectId;
    jobId?: mongoose.Types.ObjectId;
    applicationId?: mongoose.Types.ObjectId;
  };
  messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string;
    timestamp: Date;
    metadata?: {
      agent?: string;
      action?: string;
      artifactId?: string;
    };
  }>;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ChatMessageSchema = new Schema({
  role: { type: String, enum: ['system', 'user', 'assistant'], required: true },
  content: { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
  metadata: {
    agent: String,
    action: String,
    artifactId: String,
  },
}, { _id: false });

const ChatSessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    context: {
      type: { type: String, enum: ['cv_refinement', 'job_discussion', 'interview_prep', 'general'], required: true },
      cvId: { type: Schema.Types.ObjectId, ref: 'CV' },
      jobId: { type: Schema.Types.ObjectId, ref: 'Job' },
      applicationId: { type: Schema.Types.ObjectId, ref: 'Application' },
    },
    messages: [ChatMessageSchema],
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const ChatSession = mongoose.model<IChatSession>('ChatSession', ChatSessionSchema);
