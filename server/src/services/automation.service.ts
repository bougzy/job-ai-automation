import { chromium, Browser, Page, BrowserContext } from 'playwright';
import { Application, IApplication } from '../models/Application';
import { CV } from '../models/CV';
import { Job } from '../models/Job';
import { auditService } from './audit.service';
import { notificationService } from './notification.service';
import { config } from '../config';
import { logger } from '../utils/logger';

let browser: Browser | null = null;

async function getAutomationBrowser(): Promise<Browser> {
  if (!browser || !browser.isConnected()) {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
  }
  return browser;
}

export class AutomationService {
  /**
   * Execute a single job application via Playwright
   */
  async executeApplication(applicationId: string): Promise<void> {
    const app = await Application.findById(applicationId)
      .populate('jobId')
      .populate('cvId');

    if (!app) throw new Error('Application not found');

    const job = app.jobId as any;
    const cv = app.cvId as any;

    if (!job?.sourceUrl) {
      await this.failApplication(app, 'No source URL for job');
      return;
    }

    await auditService.log(applicationId, 'automation_started', `Starting automation for ${job.title}`, 'automation-agent');

    app.status = 'in_progress';
    await app.save();

    const b = await getAutomationBrowser();
    const context = await b.newContext({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const page = await context.newPage();

      // Navigate to job page
      await page.goto(job.sourceUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });

      // Add human-like delay
      await this.humanDelay(2000, 5000);

      // Check for CAPTCHA
      if (await this.detectCaptcha(page)) {
        app.status = 'paused_captcha';
        await app.save();
        await auditService.log(applicationId, 'captcha_detected', 'CAPTCHA detected - pausing automation', 'automation-agent');
        await notificationService.notify({
          userId: app.userId.toString(),
          type: 'error',
          title: 'CAPTCHA Detected',
          body: `Automation paused for ${job.title} - CAPTCHA requires manual intervention`,
        });
        return;
      }

      // Check for MFA/login requirement
      if (await this.detectLoginRequired(page)) {
        app.status = 'paused_mfa';
        await app.save();
        await auditService.log(applicationId, 'login_required', 'Login/MFA required - pausing automation', 'automation-agent');
        await notificationService.notify({
          userId: app.userId.toString(),
          type: 'error',
          title: 'Login Required',
          body: `Automation paused for ${job.title} - please log in manually`,
        });
        return;
      }

      // Platform-specific application logic
      const platform = job.platform || 'other';
      const success = await this.applyOnPlatform(page, platform, cv, job);

      if (success) {
        app.status = 'submitted';
        app.appliedAt = new Date();
        await auditService.log(applicationId, 'application_submitted', `Successfully applied to ${job.title}`, 'automation-agent');
      } else {
        app.status = 'manual_required';
        await auditService.log(applicationId, 'manual_required', 'Automation could not complete - manual application needed', 'automation-agent');
      }

      await app.save();
    } catch (error: any) {
      await this.failApplication(app, error.message);
    } finally {
      await context.close();
    }
  }

  /**
   * Platform-specific application handlers
   */
  private async applyOnPlatform(page: Page, platform: string, cv: any, job: any): Promise<boolean> {
    // Generic application handler - tries common patterns
    try {
      // Look for "Apply" button
      const applyButton = await page.$('button:has-text("Apply"), a:has-text("Apply"), [data-testid*="apply"], .apply-button, #apply-button');

      if (applyButton) {
        await this.humanDelay(1000, 2000);
        await applyButton.click();
        await page.waitForTimeout(3000);

        // Look for file upload input
        const fileInput = await page.$('input[type="file"]');
        if (fileInput && cv.pdfBuffer) {
          // Save PDF to temp file for upload
          const fs = require('fs');
          const path = require('path');
          const os = require('os');
          const tempPath = path.join(os.tmpdir(), `cv-${Date.now()}.pdf`);
          fs.writeFileSync(tempPath, cv.pdfBuffer);
          await fileInput.setInputFiles(tempPath);
          fs.unlinkSync(tempPath);
          await this.humanDelay(1000, 2000);
        }

        // Try to fill common form fields
        await this.fillFormFields(page, cv.structuredData);

        // Look for submit button
        const submitButton = await page.$('button[type="submit"], button:has-text("Submit"), button:has-text("Send"), button:has-text("Complete")');
        if (submitButton) {
          await this.humanDelay(1000, 3000);
          await submitButton.click();
          await page.waitForTimeout(3000);

          // Check for success indicators
          const pageText = await page.textContent('body') || '';
          const successIndicators = ['thank you', 'application received', 'successfully submitted', 'confirmation'];
          if (successIndicators.some(ind => pageText.toLowerCase().includes(ind))) {
            return true;
          }
        }
      }

      // If we couldn't find an apply button, mark as manual
      return false;
    } catch (error) {
      logger.error('Platform application failed', { platform, error });
      return false;
    }
  }

  /**
   * Try to fill standard form fields
   */
  private async fillFormFields(page: Page, cvData: any): Promise<void> {
    const fieldMappings = [
      { selectors: ['input[name*="name"]', 'input[placeholder*="name"]', '#name', '#fullName'], value: cvData.contactInfo?.fullName },
      { selectors: ['input[name*="email"]', 'input[type="email"]', 'input[placeholder*="email"]'], value: cvData.contactInfo?.email },
      { selectors: ['input[name*="phone"]', 'input[type="tel"]', 'input[placeholder*="phone"]'], value: cvData.contactInfo?.phone },
      { selectors: ['input[name*="linkedin"]', 'input[placeholder*="linkedin"]'], value: cvData.contactInfo?.linkedIn },
      { selectors: ['input[name*="github"]', 'input[placeholder*="github"]'], value: cvData.contactInfo?.github },
      { selectors: ['input[name*="portfolio"]', 'input[name*="website"]', 'input[placeholder*="website"]'], value: cvData.contactInfo?.portfolio },
    ];

    for (const mapping of fieldMappings) {
      if (!mapping.value) continue;
      for (const selector of mapping.selectors) {
        try {
          const field = await page.$(selector);
          if (field) {
            await field.fill('');
            await this.humanDelay(200, 500);
            await field.type(mapping.value, { delay: 50 + Math.random() * 100 });
            break;
          }
        } catch { /* Field not found, try next selector */ }
      }
    }
  }

  /**
   * Detect CAPTCHA on page
   */
  private async detectCaptcha(page: Page): Promise<boolean> {
    const captchaSelectors = [
      'iframe[src*="recaptcha"]',
      'iframe[src*="hcaptcha"]',
      '.g-recaptcha',
      '.h-captcha',
      '#captcha',
      '[data-sitekey]',
      'iframe[title*="reCAPTCHA"]',
    ];

    for (const selector of captchaSelectors) {
      if (await page.$(selector)) return true;
    }
    return false;
  }

  /**
   * Detect if login is required
   */
  private async detectLoginRequired(page: Page): Promise<boolean> {
    const loginSelectors = [
      'form[action*="login"]',
      'form[action*="signin"]',
      'button:has-text("Sign In")',
      'button:has-text("Log In")',
      'input[name="password"]',
    ];

    // Check URL for login redirect
    const url = page.url().toLowerCase();
    if (url.includes('login') || url.includes('signin') || url.includes('auth')) {
      return true;
    }

    for (const selector of loginSelectors) {
      if (await page.$(selector)) return true;
    }
    return false;
  }

  /**
   * Add human-like delay between actions
   */
  private async humanDelay(minMs: number, maxMs: number): Promise<void> {
    const delay = minMs + Math.random() * (maxMs - minMs);
    await new Promise(resolve => setTimeout(resolve, delay));
  }

  private async failApplication(app: IApplication, reason: string): Promise<void> {
    app.status = 'failed';
    app.failureReason = reason;
    await app.save();
    await auditService.log(app._id.toString(), 'application_failed', `Failed: ${reason}`, 'automation-agent');
    logger.error('Application failed', { applicationId: app._id, reason });
  }
}

export const automationService = new AutomationService();
