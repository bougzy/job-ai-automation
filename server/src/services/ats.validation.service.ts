import { ATSScore, ATSIssue, StructuredCV } from '../types';
import { logger } from '../utils/logger';

const REQUIRED_SECTIONS = ['summary', 'skills', 'experience', 'education'];
const VALID_HEADINGS = [
  'summary', 'professional summary', 'objective', 'profile',
  'skills', 'technical skills', 'core competencies',
  'experience', 'work experience', 'professional experience', 'employment history',
  'education', 'academic background',
  'certifications', 'certificates', 'licenses',
  'projects', 'key projects', 'selected projects',
];

export class ATSValidationService {
  /**
   * Run full ATS validation on a structured CV
   */
  validate(cv: StructuredCV, jobKeywords?: string[]): ATSScore {
    const issues: ATSIssue[] = [];
    const suggestions: string[] = [];

    const sectionScore = this.checkSections(cv, issues, suggestions);
    const keywordScore = jobKeywords
      ? this.checkKeywordCoverage(cv, jobKeywords, issues, suggestions)
      : 80; // Default if no job keywords provided
    const parsingScore = this.checkParsingIntegrity(cv, issues, suggestions);
    const readabilityScore = this.checkReadability(cv, issues, suggestions);
    const formatScore = this.checkFormatCompliance(cv, issues, suggestions);

    const overall = Math.round(
      sectionScore * 0.2 +
      keywordScore * 0.3 +
      parsingScore * 0.2 +
      readabilityScore * 0.15 +
      formatScore * 0.15
    );

    const result: ATSScore = {
      overall,
      breakdown: {
        sectionDetection: sectionScore,
        keywordCoverage: keywordScore,
        parsingIntegrity: parsingScore,
        readability: readabilityScore,
        formatCompliance: formatScore,
      },
      issues,
      suggestions,
    };

    logger.info('ATS validation complete', { overall, issueCount: issues.length });
    return result;
  }

  private checkSections(cv: StructuredCV, issues: ATSIssue[], suggestions: string[]): number {
    let score = 100;
    const missing: string[] = [];

    if (!cv.summary || cv.summary.trim().length === 0) {
      missing.push('Summary');
      score -= 15;
    }
    if (!cv.skills || cv.skills.length === 0) {
      missing.push('Skills');
      score -= 25;
    }
    if (!cv.experience || cv.experience.length === 0) {
      missing.push('Experience');
      score -= 30;
    }
    if (!cv.education || cv.education.length === 0) {
      missing.push('Education');
      score -= 10;
    }

    if (missing.length > 0) {
      issues.push({
        severity: 'error',
        category: 'sections',
        message: `Missing required sections: ${missing.join(', ')}`,
        fix: `Add the following sections to your CV: ${missing.join(', ')}`,
      });
    }

    // Check summary length
    if (cv.summary && cv.summary.length < 50) {
      issues.push({
        severity: 'warning',
        category: 'sections',
        message: 'Professional summary is too short (under 50 characters)',
        fix: 'Write a 2-3 sentence professional summary highlighting key qualifications',
      });
      score -= 5;
    }

    if (cv.summary && cv.summary.length > 500) {
      issues.push({
        severity: 'warning',
        category: 'sections',
        message: 'Professional summary is too long (over 500 characters)',
        fix: 'Keep your summary concise - 2-4 sentences maximum',
      });
      score -= 5;
    }

    return Math.max(0, score);
  }

  private checkKeywordCoverage(
    cv: StructuredCV,
    keywords: string[],
    issues: ATSIssue[],
    suggestions: string[]
  ): number {
    if (keywords.length === 0) return 80;

    const cvText = this.flattenCVToText(cv).toLowerCase();
    const matched: string[] = [];
    const missed: string[] = [];

    for (const keyword of keywords) {
      if (cvText.includes(keyword.toLowerCase())) {
        matched.push(keyword);
      } else {
        missed.push(keyword);
      }
    }

    const coverageRatio = matched.length / keywords.length;
    const score = Math.round(coverageRatio * 100);

    if (missed.length > 0) {
      issues.push({
        severity: missed.length > keywords.length * 0.5 ? 'error' : 'warning',
        category: 'keywords',
        message: `Missing ${missed.length} of ${keywords.length} target keywords`,
        fix: `Consider adding these keywords where truthfully applicable: ${missed.slice(0, 10).join(', ')}`,
      });
    }

    if (matched.length > 0) {
      suggestions.push(`Good keyword match: ${matched.slice(0, 5).join(', ')} and ${Math.max(0, matched.length - 5)} more`);
    }

    return score;
  }

  private checkParsingIntegrity(cv: StructuredCV, issues: ATSIssue[], suggestions: string[]): number {
    let score = 100;

    // Check contact info
    if (!cv.contactInfo.email) {
      issues.push({ severity: 'error', category: 'parsing', message: 'Missing email address', fix: 'Add your email address' });
      score -= 15;
    }
    if (!cv.contactInfo.fullName) {
      issues.push({ severity: 'error', category: 'parsing', message: 'Missing full name', fix: 'Add your full name at the top' });
      score -= 15;
    }

    // Check experience entries have dates
    for (const exp of cv.experience || []) {
      if (!exp.startDate) {
        issues.push({
          severity: 'warning',
          category: 'parsing',
          message: `Missing start date for ${exp.company} - ${exp.title}`,
          fix: 'Add start and end dates for all positions',
        });
        score -= 5;
      }
      if (exp.bullets.length === 0) {
        issues.push({
          severity: 'warning',
          category: 'parsing',
          message: `No bullet points for ${exp.company} - ${exp.title}`,
          fix: 'Add 3-5 achievement-oriented bullet points per position',
        });
        score -= 5;
      }
    }

    // Check for consistent date format
    const dates = this.extractAllDates(cv);
    if (dates.length > 0 && !this.areDatesConsistent(dates)) {
      issues.push({
        severity: 'warning',
        category: 'parsing',
        message: 'Inconsistent date formats detected',
        fix: 'Use consistent date format throughout (e.g., "Jan 2020" or "2020-01")',
      });
      score -= 10;
    }

    return Math.max(0, score);
  }

  private checkReadability(cv: StructuredCV, issues: ATSIssue[], suggestions: string[]): number {
    let score = 100;

    // Check bullet point length
    for (const exp of cv.experience || []) {
      for (const bullet of exp.bullets) {
        if (bullet.length > 200) {
          issues.push({
            severity: 'info',
            category: 'readability',
            message: `Long bullet point in ${exp.company}: "${bullet.substring(0, 60)}..."`,
            fix: 'Keep bullet points under 150 characters for better readability',
          });
          score -= 2;
        }
        if (bullet.length < 20) {
          score -= 1;
        }
      }
    }

    // Check total skills count
    if (cv.skills && cv.skills.length > 30) {
      issues.push({
        severity: 'warning',
        category: 'readability',
        message: 'Too many skills listed (over 30)',
        fix: 'Focus on 15-25 most relevant skills',
      });
      score -= 10;
    }

    return Math.max(0, score);
  }

  private checkFormatCompliance(cv: StructuredCV, issues: ATSIssue[], suggestions: string[]): number {
    // Since we generate from structured data, format compliance is inherently enforced.
    // This check validates the structured data won't produce non-compliant output.
    let score = 100;

    suggestions.push('CV is generated from structured data - format compliance is enforced by the system');

    // Verify no special characters in critical fields
    const specialCharRegex = /[^\w\s\-.,;:()@/+#&'"!?]/;
    if (cv.contactInfo.fullName && specialCharRegex.test(cv.contactInfo.fullName)) {
      issues.push({
        severity: 'info',
        category: 'format',
        message: 'Special characters detected in name',
      });
      score -= 5;
    }

    return Math.max(0, score);
  }

  private flattenCVToText(cv: StructuredCV): string {
    const parts: string[] = [
      cv.summary || '',
      ...(cv.skills || []).map(s => s.name),
      ...(cv.experience || []).flatMap(e => [e.title, e.company, ...e.bullets, ...(e.metrics || [])]),
      ...(cv.education || []).flatMap(e => [e.degree, e.field, e.institution]),
      ...(cv.certifications || []).map(c => c.name),
      ...(cv.projects || []).flatMap(p => [p.name, p.description, ...p.technologies, ...p.bullets]),
    ];
    return parts.join(' ');
  }

  private extractAllDates(cv: StructuredCV): string[] {
    const dates: string[] = [];
    for (const exp of cv.experience || []) {
      if (exp.startDate) dates.push(exp.startDate);
      if (exp.endDate) dates.push(exp.endDate);
    }
    for (const edu of cv.education || []) {
      if (edu.startDate) dates.push(edu.startDate);
      if (edu.endDate) dates.push(edu.endDate);
    }
    return dates;
  }

  private areDatesConsistent(dates: string[]): boolean {
    // Simple heuristic: check if all dates follow similar patterns
    const patterns = dates.map(d => {
      if (/^\d{4}-\d{2}$/.test(d)) return 'YYYY-MM';
      if (/^\d{4}$/.test(d)) return 'YYYY';
      if (/^[A-Za-z]+ \d{4}$/.test(d)) return 'Mon YYYY';
      if (/^\d{2}\/\d{4}$/.test(d)) return 'MM/YYYY';
      return 'other';
    });
    const uniquePatterns = new Set(patterns);
    return uniquePatterns.size <= 2; // Allow at most 2 different patterns
  }
}

export const atsValidationService = new ATSValidationService();
