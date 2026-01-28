// ─── Core domain types ───

export interface SkillEntry {
  name: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'expert';
  yearsOfExperience?: number;
  category: string; // e.g., "frontend", "backend", "devops", "design"
}

export interface ExperienceEntry {
  company: string;
  title: string;
  location?: string;
  startDate: string;
  endDate?: string;
  current: boolean;
  bullets: string[];
  metrics?: string[];
}

export interface EducationEntry {
  institution: string;
  degree: string;
  field: string;
  startDate?: string;
  endDate?: string;
  gpa?: string;
}

export interface CertificationEntry {
  name: string;
  issuer: string;
  date?: string;
  url?: string;
}

export interface ProjectEntry {
  name: string;
  description: string;
  technologies: string[];
  url?: string;
  bullets: string[];
}

export interface MasterProfile {
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  linkedIn?: string;
  github?: string;
  portfolio?: string;
  summary: string;
  skills: SkillEntry[];
  experience: ExperienceEntry[];
  education: EducationEntry[];
  certifications: CertificationEntry[];
  projects: ProjectEntry[];
}

export interface JobPreferences {
  targetRoles: string[];
  locations: string[];
  remotePreference: 'remote' | 'hybrid' | 'onsite' | 'any';
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  industries: string[];
  companySizePreference?: 'startup' | 'mid' | 'enterprise' | 'any';
  jobCategories: string[];  // frontend, backend, ai, web3, crm, social-media, wordpress, etc.
  excludeCompanies?: string[];
  mustHaveKeywords?: string[];
  niceToHaveKeywords?: string[];
}

export interface CVSection {
  heading: string;
  content: any;
  order: number;
}

export interface StructuredCV {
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
  skills: SkillEntry[];
  experience: ExperienceEntry[];
  education: EducationEntry[];
  certifications: CertificationEntry[];
  projects: ProjectEntry[];
  template: string;
}

export interface ATSScore {
  overall: number;
  breakdown: {
    sectionDetection: number;
    keywordCoverage: number;
    parsingIntegrity: number;
    readability: number;
    formatCompliance: number;
  };
  issues: ATSIssue[];
  suggestions: string[];
}

export interface ATSIssue {
  severity: 'error' | 'warning' | 'info';
  category: string;
  message: string;
  fix?: string;
}

export interface ParsedJob {
  title: string;
  company?: string;
  location?: string;
  jobType?: 'full-time' | 'part-time' | 'contract' | 'freelance' | 'internship';
  remoteType?: 'remote' | 'hybrid' | 'onsite';
  experienceLevel?: 'entry' | 'mid' | 'senior' | 'lead' | 'executive';
  requiredSkills: string[];
  preferredSkills: string[];
  keywords: string[];
  description: string;
  responsibilities: string[];
  requirements: string[];
  salaryRange?: { min?: number; max?: number; currency?: string };
  postedDate?: string;
  sourceUrl?: string;
  platform?: string;
  rawHtml?: string;
  category?: string;
}

export interface JobFreshness {
  postedDate: string | null;
  ageHours: number | null;
  confidence: 'high' | 'medium' | 'low' | 'unknown';
  source: string;
  isFresh: boolean;
  autoApplyEligible: boolean;
}

export interface JobFitScore {
  overall: number;
  skillMatch: number;
  experienceMatch: number;
  preferenceAlignment: number;
  keywordOverlap: number;
  explanation: string[];
  matchedSkills: string[];
  missingSkills: string[];
}

export interface ApplicationRecord {
  jobId: string;
  userId: string;
  cvVersionId: string;
  coverLetterId?: string;
  atsScore: number;
  jobFitScore: number;
  status: ApplicationStatus;
  mode: 'manual' | 'assisted' | 'automatic';
  batchId?: string;
  platform?: string;
  appliedAt?: Date;
  failureReason?: string;
  responseType?: 'none' | 'positive' | 'negative' | 'interview' | 'offer' | 'rejection';
  responseDate?: Date;
  responseDetails?: string;
  auditLog: AuditEntry[];
}

export type ApplicationStatus =
  | 'queued'
  | 'in_progress'
  | 'paused_captcha'
  | 'paused_mfa'
  | 'submitted'
  | 'failed'
  | 'skipped'
  | 'manual_required';

export interface AuditEntry {
  timestamp: Date;
  action: string;
  details: string;
  agent?: string;
  metadata?: Record<string, any>;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  timestamp: Date;
  metadata?: {
    agent?: string;
    action?: string;
    artifactId?: string;
  };
}

export interface NotificationPayload {
  userId: string;
  type: 'job_found' | 'application_sent' | 'response_received' | 'interview_prep' | 'batch_complete' | 'error';
  title: string;
  body: string;
  data?: Record<string, any>;
}

export interface ScrapingTarget {
  platform: string;
  baseUrl: string;
  searchParams: Record<string, string>;
  category: string;
  selectors: {
    jobList: string;
    title: string;
    company: string;
    location: string;
    link: string;
    date?: string;
    description?: string;
  };
}
