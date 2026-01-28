import mongoose, { Schema, Document } from 'mongoose';

export interface IJob extends Document {
  title: string;
  company?: string;
  location?: string;
  jobType?: string;
  remoteType?: string;
  experienceLevel?: string;
  requiredSkills: string[];
  preferredSkills: string[];
  keywords: string[];
  description: string;
  responsibilities: string[];
  requirements: string[];
  salaryRange?: {
    min?: number;
    max?: number;
    currency?: string;
  };
  postedDate?: Date;
  discoveredAt: Date;
  sourceUrl?: string;
  platform?: string;
  category?: string;
  rawHtml?: string;
  freshness: {
    ageHours: number | null;
    confidence: string;
    source: string;
    isFresh: boolean;
    autoApplyEligible: boolean;
  };
  status: 'active' | 'expired' | 'applied' | 'skipped';
  addedBy: 'scraper' | 'user' | 'feed';
  createdAt: Date;
  updatedAt: Date;
}

const JobSchema = new Schema(
  {
    title: { type: String, required: true, index: true },
    company: { type: String, index: true },
    location: String,
    jobType: { type: String, enum: ['full-time', 'part-time', 'contract', 'freelance', 'internship'] },
    remoteType: { type: String, enum: ['remote', 'hybrid', 'onsite'] },
    experienceLevel: { type: String, enum: ['entry', 'mid', 'senior', 'lead', 'executive'] },
    requiredSkills: [String],
    preferredSkills: [String],
    keywords: [String],
    description: { type: String, required: true },
    responsibilities: [String],
    requirements: [String],
    salaryRange: {
      min: Number,
      max: Number,
      currency: { type: String, default: 'USD' },
    },
    postedDate: Date,
    discoveredAt: { type: Date, default: Date.now },
    sourceUrl: { type: String, unique: true, sparse: true },
    platform: String,
    category: String,
    rawHtml: String,
    freshness: {
      ageHours: Number,
      confidence: { type: String, enum: ['high', 'medium', 'low', 'unknown'], default: 'unknown' },
      source: String,
      isFresh: { type: Boolean, default: false },
      autoApplyEligible: { type: Boolean, default: false },
    },
    status: { type: String, enum: ['active', 'expired', 'applied', 'skipped'], default: 'active' },
    addedBy: { type: String, enum: ['scraper', 'user', 'feed'], default: 'user' },
  },
  { timestamps: true }
);

JobSchema.index({ category: 1, status: 1 });
JobSchema.index({ postedDate: -1 });
JobSchema.index({ 'freshness.autoApplyEligible': 1 });

export const Job = mongoose.model<IJob>('Job', JobSchema);
