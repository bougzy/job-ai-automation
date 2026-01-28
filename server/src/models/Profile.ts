import mongoose, { Schema, Document } from 'mongoose';

const SkillEntrySchema = new Schema({
  name: { type: String, required: true },
  level: { type: String, enum: ['beginner', 'intermediate', 'advanced', 'expert'], default: 'intermediate' },
  yearsOfExperience: Number,
  category: { type: String, required: true },
}, { _id: false });

const ExperienceEntrySchema = new Schema({
  company: { type: String, required: true },
  title: { type: String, required: true },
  location: String,
  startDate: { type: String, required: true },
  endDate: String,
  current: { type: Boolean, default: false },
  bullets: [String],
  metrics: [String],
}, { _id: false });

const EducationEntrySchema = new Schema({
  institution: { type: String, required: true },
  degree: { type: String, required: true },
  field: { type: String, required: true },
  startDate: String,
  endDate: String,
  gpa: String,
}, { _id: false });

const CertificationEntrySchema = new Schema({
  name: { type: String, required: true },
  issuer: { type: String, required: true },
  date: String,
  url: String,
}, { _id: false });

const ProjectEntrySchema = new Schema({
  name: { type: String, required: true },
  description: { type: String, required: true },
  technologies: [String],
  url: String,
  bullets: [String],
}, { _id: false });

const JobPreferencesSchema = new Schema({
  targetRoles: [String],
  locations: [String],
  remotePreference: { type: String, enum: ['remote', 'hybrid', 'onsite', 'any'], default: 'any' },
  salaryMin: Number,
  salaryMax: Number,
  salaryCurrency: { type: String, default: 'USD' },
  industries: [String],
  companySizePreference: { type: String, enum: ['startup', 'mid', 'enterprise', 'any'], default: 'any' },
  jobCategories: [String],
  excludeCompanies: [String],
  mustHaveKeywords: [String],
  niceToHaveKeywords: [String],
}, { _id: false });

export interface IProfile extends Document {
  userId: mongoose.Types.ObjectId;
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  linkedIn?: string;
  github?: string;
  portfolio?: string;
  summary: string;
  skills: any[];
  experience: any[];
  education: any[];
  certifications: any[];
  projects: any[];
  preferences: any;
  rawCvText?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    fullName: { type: String, required: true },
    email: { type: String, required: true },
    phone: String,
    location: String,
    linkedIn: String,
    github: String,
    portfolio: String,
    summary: { type: String, default: '' },
    skills: [SkillEntrySchema],
    experience: [ExperienceEntrySchema],
    education: [EducationEntrySchema],
    certifications: [CertificationEntrySchema],
    projects: [ProjectEntrySchema],
    preferences: { type: JobPreferencesSchema, default: () => ({}) },
    rawCvText: String,
  },
  { timestamps: true }
);

export const Profile = mongoose.model<IProfile>('Profile', ProfileSchema);
