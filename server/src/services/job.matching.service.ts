import { IProfile } from '../models/Profile';
import { IJob } from '../models/Job';
import { JobFitScore } from '../types';
import { logger } from '../utils/logger';

export class JobMatchingService {
  /**
   * Score how well a job matches a user's profile and preferences
   */
  score(profile: IProfile, job: IJob): JobFitScore {
    const profileObj = profile.toObject();
    const jobObj = job.toObject();

    const skillMatch = this.calculateSkillMatch(profileObj, jobObj);
    const experienceMatch = this.calculateExperienceMatch(profileObj, jobObj);
    const preferenceAlignment = this.calculatePreferenceAlignment(profileObj, jobObj);
    const keywordOverlap = this.calculateKeywordOverlap(profileObj, jobObj);

    const overall = Math.round(
      skillMatch.score * 0.35 +
      experienceMatch.score * 0.25 +
      preferenceAlignment.score * 0.20 +
      keywordOverlap.score * 0.20
    );

    const explanation: string[] = [];

    if (skillMatch.score >= 70) explanation.push(`Strong skill match (${skillMatch.matched.length} matching skills)`);
    else if (skillMatch.score >= 40) explanation.push(`Partial skill match (${skillMatch.matched.length} of ${jobObj.requiredSkills.length} required)`);
    else explanation.push(`Low skill match - missing key skills`);

    if (experienceMatch.score >= 70) explanation.push(`Experience level aligns well`);
    if (preferenceAlignment.score >= 70) explanation.push(`Matches your job preferences`);
    if (skillMatch.missing.length > 0) explanation.push(`Missing skills: ${skillMatch.missing.slice(0, 5).join(', ')}`);

    return {
      overall,
      skillMatch: skillMatch.score,
      experienceMatch: experienceMatch.score,
      preferenceAlignment: preferenceAlignment.score,
      keywordOverlap: keywordOverlap.score,
      explanation,
      matchedSkills: skillMatch.matched,
      missingSkills: skillMatch.missing,
    };
  }

  /**
   * Batch score multiple jobs against a profile
   */
  batchScore(profile: IProfile, jobs: IJob[]): Array<{ job: IJob; fitScore: JobFitScore }> {
    return jobs
      .map(job => ({ job, fitScore: this.score(profile, job) }))
      .sort((a, b) => b.fitScore.overall - a.fitScore.overall);
  }

  private calculateSkillMatch(profile: any, job: any): { score: number; matched: string[]; missing: string[] } {
    const userSkillsList: string[] = (profile.skills || []).map((s: any) => s.name.toLowerCase().trim());
    const userSkills = new Set(userSkillsList);

    const requiredSkills = (job.requiredSkills || []).map((s: string) => s.toLowerCase().trim());
    const preferredSkills = (job.preferredSkills || []).map((s: string) => s.toLowerCase().trim());

    const matched: string[] = [];
    const missing: string[] = [];

    for (const skill of requiredSkills) {
      // Check for exact or partial match
      const found = userSkillsList.some((us: string) =>
        us === skill ||
        us.includes(skill) ||
        skill.includes(us) ||
        this.areSkillsSimilar(us, skill)
      );

      if (found) matched.push(skill);
      else missing.push(skill);
    }

    for (const skill of preferredSkills) {
      const found = userSkillsList.some((us: string) =>
        us === skill || us.includes(skill) || skill.includes(us)
      );
      if (found && !matched.includes(skill)) matched.push(skill);
    }

    const totalRelevant = requiredSkills.length + preferredSkills.length * 0.5;
    const matchedWeight = matched.filter(m => requiredSkills.includes(m)).length +
      matched.filter(m => preferredSkills.includes(m)).length * 0.5;

    const score = totalRelevant > 0
      ? Math.min(100, Math.round((matchedWeight / totalRelevant) * 100))
      : 50;

    return { score, matched, missing };
  }

  private areSkillsSimilar(a: string, b: string): boolean {
    const synonyms: Record<string, string[]> = {
      'javascript': ['js', 'ecmascript'],
      'typescript': ['ts'],
      'react': ['reactjs', 'react.js'],
      'node': ['nodejs', 'node.js'],
      'python': ['py'],
      'postgresql': ['postgres', 'psql'],
      'mongodb': ['mongo'],
      'kubernetes': ['k8s'],
      'amazon web services': ['aws'],
      'google cloud platform': ['gcp'],
      'ci/cd': ['cicd', 'continuous integration'],
      'machine learning': ['ml'],
      'artificial intelligence': ['ai'],
      'next.js': ['nextjs', 'next'],
      'vue.js': ['vuejs', 'vue'],
      'graphql': ['gql'],
      'rest api': ['restful', 'rest'],
      'docker': ['containerization'],
      'terraform': ['iac', 'infrastructure as code'],
      'web3': ['blockchain', 'dapps'],
      'solidity': ['smart contracts'],
    };

    for (const [key, syns] of Object.entries(synonyms)) {
      const all = [key, ...syns];
      if (all.includes(a) && all.includes(b)) return true;
    }
    return false;
  }

  private calculateExperienceMatch(profile: any, job: any): { score: number } {
    const jobLevel = job.experienceLevel;
    if (!jobLevel) return { score: 60 }; // No level specified, neutral

    const totalYears = this.estimateTotalExperience(profile.experience || []);
    const levelRanges: Record<string, [number, number]> = {
      entry: [0, 2],
      mid: [2, 5],
      senior: [5, 10],
      lead: [7, 15],
      executive: [10, 30],
    };

    const range = levelRanges[jobLevel] || [0, 30];
    if (totalYears >= range[0] && totalYears <= range[1]) return { score: 90 };
    if (totalYears >= range[0] - 1 && totalYears <= range[1] + 2) return { score: 70 };
    if (totalYears < range[0]) return { score: 40 };
    return { score: 60 }; // Overqualified slightly

  }

  private estimateTotalExperience(experience: any[]): number {
    let totalMonths = 0;
    for (const exp of experience) {
      if (!exp.startDate) continue;
      const start = new Date(exp.startDate);
      const end = exp.current ? new Date() : (exp.endDate ? new Date(exp.endDate) : new Date());
      const months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
      totalMonths += Math.max(0, months);
    }
    return Math.round(totalMonths / 12);
  }

  private calculatePreferenceAlignment(profile: any, job: any): { score: number } {
    const prefs = profile.preferences || {};
    let score = 50; // Neutral start
    let factors = 0;

    // Location match
    if (prefs.locations && prefs.locations.length > 0 && job.location) {
      factors++;
      const jobLoc = job.location.toLowerCase();
      const matches = prefs.locations.some((loc: string) =>
        jobLoc.includes(loc.toLowerCase()) || loc.toLowerCase().includes(jobLoc)
      );
      if (matches) score += 15;
    }

    // Remote preference
    if (prefs.remotePreference && prefs.remotePreference !== 'any' && job.remoteType) {
      factors++;
      if (prefs.remotePreference === job.remoteType) score += 15;
    }

    // Role match
    if (prefs.targetRoles && prefs.targetRoles.length > 0 && job.title) {
      factors++;
      const jobTitle = job.title.toLowerCase();
      const matches = prefs.targetRoles.some((role: string) =>
        jobTitle.includes(role.toLowerCase()) || role.toLowerCase().includes(jobTitle)
      );
      if (matches) score += 15;
    }

    // Category match
    if (prefs.jobCategories && prefs.jobCategories.length > 0 && job.category) {
      factors++;
      if (prefs.jobCategories.includes(job.category)) score += 10;
    }

    // Excluded companies
    if (prefs.excludeCompanies && prefs.excludeCompanies.length > 0 && job.company) {
      if (prefs.excludeCompanies.some((c: string) =>
        c.toLowerCase() === job.company.toLowerCase()
      )) {
        return { score: 0 };
      }
    }

    return { score: Math.min(100, score) };
  }

  private calculateKeywordOverlap(profile: any, job: any): { score: number } {
    if (!job.keywords || job.keywords.length === 0) return { score: 50 };

    const profileText = [
      profile.summary || '',
      ...(profile.skills || []).map((s: any) => s.name),
      ...(profile.experience || []).flatMap((e: any) => [e.title, ...e.bullets]),
    ].join(' ').toLowerCase();

    let matched = 0;
    for (const keyword of job.keywords) {
      if (profileText.includes(keyword.toLowerCase())) {
        matched++;
      }
    }

    const score = Math.round((matched / job.keywords.length) * 100);
    return { score };
  }
}

export const jobMatchingService = new JobMatchingService();
