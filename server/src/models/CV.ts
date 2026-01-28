import mongoose, { Schema, Document } from 'mongoose';

export interface ICV extends Document {
  userId: mongoose.Types.ObjectId;
  profileId: mongoose.Types.ObjectId;
  name: string;
  type: 'master' | 'role_optimized' | 'job_specific';
  targetJobId?: mongoose.Types.ObjectId;
  targetRole?: string;
  structuredData: {
    contactInfo: {
      fullName: string;
      email: string;
      phone?: string;
      location?: string;
      linkedIn?: string;
      github?: string;
      portfolio?: string;
    };
    summary: string;
    skills: Array<{
      name: string;
      level: string;
      yearsOfExperience?: number;
      category: string;
    }>;
    experience: Array<{
      company: string;
      title: string;
      location?: string;
      startDate: string;
      endDate?: string;
      current: boolean;
      bullets: string[];
      metrics?: string[];
    }>;
    education: Array<{
      institution: string;
      degree: string;
      field: string;
      startDate?: string;
      endDate?: string;
      gpa?: string;
    }>;
    certifications: Array<{
      name: string;
      issuer: string;
      date?: string;
      url?: string;
    }>;
    projects: Array<{
      name: string;
      description: string;
      technologies: string[];
      url?: string;
      bullets: string[];
    }>;
  };
  template: string;
  atsScore?: {
    overall: number;
    breakdown: {
      sectionDetection: number;
      keywordCoverage: number;
      parsingIntegrity: number;
      readability: number;
      formatCompliance: number;
    };
    issues: Array<{
      severity: string;
      category: string;
      message: string;
      fix?: string;
    }>;
    suggestions: string[];
  };
  pdfUrl?: string;
  pdfBuffer?: Buffer;
  version: number;
  parentCvId?: mongoose.Types.ObjectId;
  generatedBy: 'user' | 'ai' | 'system';
  aiPromptUsed?: string;
  createdAt: Date;
  updatedAt: Date;
}

const CVSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    profileId: { type: Schema.Types.ObjectId, ref: 'Profile', required: true },
    name: { type: String, required: true },
    type: { type: String, enum: ['master', 'role_optimized', 'job_specific'], required: true },
    targetJobId: { type: Schema.Types.ObjectId, ref: 'Job' },
    targetRole: String,
    structuredData: {
      contactInfo: {
        fullName: { type: String, required: true },
        email: { type: String, required: true },
        phone: String,
        location: String,
        linkedIn: String,
        github: String,
        portfolio: String,
      },
      summary: { type: String, default: '' },
      skills: [{
        name: String,
        level: String,
        yearsOfExperience: Number,
        category: String,
        _id: false,
      }],
      experience: [{
        company: String,
        title: String,
        location: String,
        startDate: String,
        endDate: String,
        current: Boolean,
        bullets: [String],
        metrics: [String],
        _id: false,
      }],
      education: [{
        institution: String,
        degree: String,
        field: String,
        startDate: String,
        endDate: String,
        gpa: String,
        _id: false,
      }],
      certifications: [{
        name: String,
        issuer: String,
        date: String,
        url: String,
        _id: false,
      }],
      projects: [{
        name: String,
        description: String,
        technologies: [String],
        url: String,
        bullets: [String],
        _id: false,
      }],
    },
    template: { type: String, default: 'classic' },
    atsScore: {
      overall: Number,
      breakdown: {
        sectionDetection: Number,
        keywordCoverage: Number,
        parsingIntegrity: Number,
        readability: Number,
        formatCompliance: Number,
      },
      issues: [{
        severity: String,
        category: String,
        message: String,
        fix: String,
        _id: false,
      }],
      suggestions: [String],
    },
    pdfUrl: String,
    pdfBuffer: Buffer,
    version: { type: Number, default: 1 },
    parentCvId: { type: Schema.Types.ObjectId, ref: 'CV' },
    generatedBy: { type: String, enum: ['user', 'ai', 'system'], default: 'user' },
    aiPromptUsed: String,
  },
  { timestamps: true }
);

CVSchema.index({ userId: 1, type: 1 });
CVSchema.index({ userId: 1, createdAt: -1 });

export const CV = mongoose.model<ICV>('CV', CVSchema);
