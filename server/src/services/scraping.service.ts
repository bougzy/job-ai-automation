import { chromium, Browser, Page } from 'playwright';
import * as cheerio from 'cheerio';
import { Job } from '../models/Job';
import { jobParserService } from './job.parser.service';
import { ScrapingTarget } from '../types';
import { logger } from '../utils/logger';

let browser: Browser | null = null;

async function getScrapingBrowser(): Promise<Browser> {
  if (!browser || !browser.isConnected()) {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
  }
  return browser;
}

// Deep scraping targets across multiple platforms and categories
const SCRAPING_TARGETS: ScrapingTarget[] = [
  {
    platform: 'remoteok',
    baseUrl: 'https://remoteok.com',
    searchParams: {},
    category: 'remote',
    selectors: {
      jobList: 'tr.job',
      title: 'h2[itemprop="title"]',
      company: 'h3[itemprop="name"]',
      location: '.location',
      link: 'a[itemprop="url"]',
      date: 'time',
    },
  },
  {
    platform: 'weworkremotely',
    baseUrl: 'https://weworkremotely.com/remote-jobs',
    searchParams: {},
    category: 'remote',
    selectors: {
      jobList: 'li.feature',
      title: '.title',
      company: '.company',
      location: '.region',
      link: 'a',
      date: 'time',
    },
  },
];

export class ScrapingService {
  /**
   * Scrape jobs from a specific URL
   */
  async scrapeUrl(url: string): Promise<string> {
    const b = await getScrapingBrowser();
    const context = await b.newContext({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    });
    const page = await context.newPage();

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      // Wait for dynamic content
      await page.waitForTimeout(3000);
      const html = await page.content();
      return html;
    } finally {
      await page.close();
      await context.close();
    }
  }

  /**
   * Deep scrape across multiple platforms based on user preferences
   */
  async deepScrape(
    searchTerms: string[],
    categories: string[],
    maxPerPlatform: number = 20
  ): Promise<Array<{ title: string; company: string; url: string; platform: string; category: string }>> {
    const results: Array<{ title: string; company: string; url: string; platform: string; category: string }> = [];

    // Build search URLs for major platforms
    const searchUrls = this.buildSearchUrls(searchTerms, categories);

    for (const { url, platform, category } of searchUrls) {
      try {
        logger.info('Scraping platform', { platform, category, url });
        const html = await this.scrapeUrl(url);
        const jobs = this.extractJobListings(html, platform);

        for (const job of jobs.slice(0, maxPerPlatform)) {
          // Check if already in database
          if (job.url) {
            const existing = await Job.findOne({ sourceUrl: job.url });
            if (existing) continue;
          }

          results.push({ ...job, platform, category });
        }

        // Rate limit between platforms
        await new Promise(r => setTimeout(r, 5000 + Math.random() * 5000));
      } catch (error) {
        logger.error('Scraping failed for platform', { platform, error });
      }
    }

    logger.info('Deep scrape complete', { totalResults: results.length });
    return results;
  }

  /**
   * Scrape and parse a single job URL into the database
   */
  async scrapeAndParseJob(url: string): Promise<any> {
    const html = await this.scrapeUrl(url);
    return jobParserService.parseFromHtml(html, url);
  }

  /**
   * Build search URLs for various platforms based on search terms
   */
  private buildSearchUrls(terms: string[], categories: string[]): Array<{ url: string; platform: string; category: string }> {
    const urls: Array<{ url: string; platform: string; category: string }> = [];

    for (const term of terms) {
      const encoded = encodeURIComponent(term);

      // Indeed
      urls.push({
        url: `https://www.indeed.com/jobs?q=${encoded}&sort=date&fromage=2`,
        platform: 'indeed',
        category: this.categorizeSearchTerm(term),
      });

      // LinkedIn (public search)
      urls.push({
        url: `https://www.linkedin.com/jobs/search/?keywords=${encoded}&sortBy=DD&f_TPR=r86400`,
        platform: 'linkedin',
        category: this.categorizeSearchTerm(term),
      });

      // RemoteOK
      urls.push({
        url: `https://remoteok.com/remote-${encoded.replace(/%20/g, '-')}-jobs`,
        platform: 'remoteok',
        category: this.categorizeSearchTerm(term),
      });

      // We Work Remotely
      urls.push({
        url: `https://weworkremotely.com/remote-jobs/search?term=${encoded}`,
        platform: 'weworkremotely',
        category: this.categorizeSearchTerm(term),
      });
    }

    // Add category-specific sources
    for (const cat of categories) {
      if (cat === 'web3' || cat === 'blockchain') {
        urls.push({ url: 'https://web3.career', platform: 'web3career', category: 'web3' });
        urls.push({ url: 'https://crypto.jobs', platform: 'cryptojobs', category: 'web3' });
      }
      if (cat === 'ai-ml') {
        urls.push({ url: `https://www.indeed.com/jobs?q=artificial+intelligence+machine+learning&sort=date&fromage=2`, platform: 'indeed', category: 'ai-ml' });
      }
      if (cat === 'wordpress' || cat === 'cms') {
        urls.push({ url: `https://www.indeed.com/jobs?q=wordpress+developer&sort=date&fromage=2`, platform: 'indeed', category: 'wordpress' });
      }
      if (cat === 'social-media') {
        urls.push({ url: `https://www.indeed.com/jobs?q=social+media+manager&sort=date&fromage=2`, platform: 'indeed', category: 'social-media' });
      }
      if (cat === 'crm') {
        urls.push({ url: `https://www.indeed.com/jobs?q=CRM+developer+salesforce&sort=date&fromage=2`, platform: 'indeed', category: 'crm' });
      }
    }

    return urls;
  }

  /**
   * Extract job listings from scraped HTML
   */
  private extractJobListings(html: string, platform: string): Array<{ title: string; company: string; url: string }> {
    const $ = cheerio.load(html);
    const jobs: Array<{ title: string; company: string; url: string }> = [];

    // Platform-specific extraction
    if (platform === 'indeed') {
      $('div.job_seen_beacon, .jobsearch-ResultsList .result').each((_, el) => {
        const title = $(el).find('h2.jobTitle, .jobTitle').text().trim();
        const company = $(el).find('.companyName, .company').text().trim();
        const link = $(el).find('a[data-jk], h2 a').attr('href');
        if (title && link) {
          jobs.push({ title, company, url: link.startsWith('http') ? link : `https://www.indeed.com${link}` });
        }
      });
    } else if (platform === 'linkedin') {
      $('li.jobs-search-results__list-item, .base-card').each((_, el) => {
        const title = $(el).find('.base-search-card__title, .job-card-list__title').text().trim();
        const company = $(el).find('.base-search-card__subtitle, .job-card-container__company-name').text().trim();
        const link = $(el).find('a.base-card__full-link, a.job-card-list__title').attr('href');
        if (title && link) {
          jobs.push({ title, company, url: link });
        }
      });
    } else if (platform === 'remoteok') {
      $('tr.job').each((_, el) => {
        const title = $(el).find('h2[itemprop="title"]').text().trim();
        const company = $(el).find('h3[itemprop="name"]').text().trim();
        const link = $(el).find('a[itemprop="url"]').attr('href');
        if (title && link) {
          jobs.push({ title, company, url: link.startsWith('http') ? link : `https://remoteok.com${link}` });
        }
      });
    } else if (platform === 'weworkremotely') {
      $('li.feature').each((_, el) => {
        const title = $(el).find('.title').text().trim();
        const company = $(el).find('.company').text().trim();
        const link = $(el).find('a').attr('href');
        if (title && link) {
          jobs.push({ title, company, url: link.startsWith('http') ? link : `https://weworkremotely.com${link}` });
        }
      });
    } else {
      // Generic extraction attempt
      $('a').each((_, el) => {
        const href = $(el).attr('href') || '';
        const text = $(el).text().trim();
        if (text.length > 10 && text.length < 150 && (href.includes('job') || href.includes('career') || href.includes('position'))) {
          jobs.push({ title: text, company: '', url: href });
        }
      });
    }

    return jobs;
  }

  private categorizeSearchTerm(term: string): string {
    const lower = term.toLowerCase();
    const categoryMap: Record<string, string[]> = {
      frontend: ['react', 'vue', 'angular', 'frontend', 'front-end', 'ui', 'css', 'html', 'javascript', 'typescript'],
      backend: ['node', 'python', 'java', 'golang', 'backend', 'back-end', 'api', 'express', 'django', 'spring'],
      fullstack: ['fullstack', 'full-stack', 'full stack'],
      'ai-ml': ['ai', 'machine learning', 'ml', 'deep learning', 'nlp', 'data science', 'artificial intelligence'],
      devops: ['devops', 'sre', 'kubernetes', 'docker', 'terraform', 'aws', 'cloud'],
      web3: ['web3', 'blockchain', 'solidity', 'crypto', 'defi', 'smart contract'],
      mobile: ['ios', 'android', 'react native', 'flutter', 'mobile'],
      wordpress: ['wordpress', 'wp', 'elementor', 'woocommerce'],
      crm: ['salesforce', 'hubspot', 'crm', 'dynamics'],
      'social-media': ['social media', 'content', 'community manager'],
      management: ['project manager', 'product manager', 'scrum', 'agile', 'manager'],
      design: ['ui/ux', 'figma', 'designer', 'graphic design'],
    };

    for (const [cat, keywords] of Object.entries(categoryMap)) {
      if (keywords.some(k => lower.includes(k))) return cat;
    }
    return 'other';
  }
}

export const scrapingService = new ScrapingService();
