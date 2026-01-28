import { chromium, Browser } from 'playwright';
import { CV, ICV } from '../models/CV';
import { StructuredCV } from '../types';
import { NotFoundError } from '../utils/errors';
import { logger } from '../utils/logger';

let browser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (!browser || !browser.isConnected()) {
    browser = await chromium.launch({ headless: true });
  }
  return browser;
}

export class PDFGeneratorService {
  /**
   * Generate ATS-compliant HTML from structured CV data
   */
  generateHTML(cv: StructuredCV, template: string = 'classic'): string {
    const templates: Record<string, (cv: StructuredCV) => string> = {
      classic: this.classicTemplate,
      modern: this.modernTemplate,
      minimal: this.minimalTemplate,
    };

    const templateFn = templates[template] || templates.classic;
    return templateFn(cv);
  }

  /**
   * Generate PDF buffer from structured CV
   */
  async generatePDF(cvId: string, userId: string): Promise<Buffer> {
    const cv = await CV.findById(cvId);
    if (!cv || cv.userId.toString() !== userId) throw new NotFoundError('CV');

    const html = this.generateHTML(cv.structuredData as unknown as StructuredCV, cv.template);
    const pdfBuffer = await this.htmlToPdf(html);

    cv.pdfBuffer = pdfBuffer;
    await cv.save();

    logger.info('PDF generated', { cvId, userId, size: pdfBuffer.length });
    return pdfBuffer;
  }

  /**
   * Convert HTML string to PDF using Playwright
   */
  async htmlToPdf(html: string): Promise<Buffer> {
    const b = await getBrowser();
    const page = await b.newPage();

    try {
      await page.setContent(html, { waitUntil: 'networkidle' });
      const pdf = await page.pdf({
        format: 'A4',
        margin: { top: '0.5in', bottom: '0.5in', left: '0.6in', right: '0.6in' },
        printBackground: false,
        preferCSSPageSize: false,
      });
      return Buffer.from(pdf);
    } finally {
      await page.close();
    }
  }

  /**
   * Classic ATS-safe template - single column, standard headings, plain text
   */
  private classicTemplate(cv: StructuredCV): string {
    const escapeHtml = (s: string | undefined) => (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Calibri', 'Arial', sans-serif;
    font-size: 11pt;
    line-height: 1.4;
    color: #000000;
    background: #ffffff;
  }
  .container { max-width: 100%; padding: 0; }
  .header { text-align: center; margin-bottom: 12pt; border-bottom: 1pt solid #000; padding-bottom: 8pt; }
  .header h1 { font-size: 18pt; font-weight: bold; margin-bottom: 4pt; }
  .header .contact { font-size: 10pt; }
  .header .contact span { margin: 0 6pt; }
  .section { margin-bottom: 10pt; }
  .section h2 {
    font-size: 12pt;
    font-weight: bold;
    text-transform: uppercase;
    border-bottom: 1pt solid #000;
    padding-bottom: 2pt;
    margin-bottom: 6pt;
  }
  .exp-entry { margin-bottom: 8pt; }
  .exp-header { display: flex; justify-content: space-between; align-items: baseline; }
  .exp-title { font-weight: bold; font-size: 11pt; }
  .exp-company { font-style: italic; }
  .exp-date { font-size: 10pt; text-align: right; white-space: nowrap; }
  .exp-location { font-size: 10pt; }
  ul { margin-left: 18pt; margin-top: 3pt; }
  li { margin-bottom: 2pt; font-size: 10.5pt; }
  .skills-list { font-size: 10.5pt; }
  .skill-category { margin-bottom: 3pt; }
  .skill-category strong { font-weight: bold; }
  .edu-entry { margin-bottom: 6pt; }
  .cert-entry { margin-bottom: 3pt; font-size: 10.5pt; }
  .project-entry { margin-bottom: 6pt; }
  @media print {
    body { font-size: 10.5pt; }
  }
</style>
</head>
<body>
<div class="container">
  <div class="header">
    <h1>${escapeHtml(cv.contactInfo.fullName)}</h1>
    <div class="contact">
      ${cv.contactInfo.email ? `<span>${escapeHtml(cv.contactInfo.email)}</span>` : ''}
      ${cv.contactInfo.phone ? `<span>| ${escapeHtml(cv.contactInfo.phone)}</span>` : ''}
      ${cv.contactInfo.location ? `<span>| ${escapeHtml(cv.contactInfo.location)}</span>` : ''}
      ${cv.contactInfo.linkedIn ? `<span>| ${escapeHtml(cv.contactInfo.linkedIn)}</span>` : ''}
      ${cv.contactInfo.github ? `<span>| ${escapeHtml(cv.contactInfo.github)}</span>` : ''}
      ${cv.contactInfo.portfolio ? `<span>| ${escapeHtml(cv.contactInfo.portfolio)}</span>` : ''}
    </div>
  </div>

  ${cv.summary ? `
  <div class="section">
    <h2>Professional Summary</h2>
    <p>${escapeHtml(cv.summary)}</p>
  </div>
  ` : ''}

  ${cv.skills && cv.skills.length > 0 ? `
  <div class="section">
    <h2>Skills</h2>
    <div class="skills-list">
      ${this.groupSkillsByCategory(cv.skills).map(([cat, skills]) =>
        `<div class="skill-category"><strong>${escapeHtml(cat)}:</strong> ${skills.map(s => escapeHtml(s.name)).join(', ')}</div>`
      ).join('\n')}
    </div>
  </div>
  ` : ''}

  ${cv.experience && cv.experience.length > 0 ? `
  <div class="section">
    <h2>Experience</h2>
    ${cv.experience.map(exp => `
    <div class="exp-entry">
      <div class="exp-header">
        <div>
          <span class="exp-title">${escapeHtml(exp.title)}</span>
          <span class="exp-company"> - ${escapeHtml(exp.company)}</span>
          ${exp.location ? `<span class="exp-location"> | ${escapeHtml(exp.location)}</span>` : ''}
        </div>
        <div class="exp-date">${escapeHtml(exp.startDate)} - ${exp.current ? 'Present' : escapeHtml(exp.endDate || '')}</div>
      </div>
      ${exp.bullets && exp.bullets.length > 0 ? `
      <ul>
        ${exp.bullets.map(b => `<li>${escapeHtml(b)}</li>`).join('\n')}
      </ul>
      ` : ''}
    </div>
    `).join('\n')}
  </div>
  ` : ''}

  ${cv.education && cv.education.length > 0 ? `
  <div class="section">
    <h2>Education</h2>
    ${cv.education.map(edu => `
    <div class="edu-entry">
      <div class="exp-header">
        <div>
          <span class="exp-title">${escapeHtml(edu.degree)} in ${escapeHtml(edu.field)}</span>
          <span class="exp-company"> - ${escapeHtml(edu.institution)}</span>
        </div>
        <div class="exp-date">${edu.startDate ? escapeHtml(edu.startDate) + ' - ' : ''}${escapeHtml(edu.endDate || '')}</div>
      </div>
      ${edu.gpa ? `<div>GPA: ${escapeHtml(edu.gpa)}</div>` : ''}
    </div>
    `).join('\n')}
  </div>
  ` : ''}

  ${cv.certifications && cv.certifications.length > 0 ? `
  <div class="section">
    <h2>Certifications</h2>
    ${cv.certifications.map(cert => `
    <div class="cert-entry">${escapeHtml(cert.name)} - ${escapeHtml(cert.issuer)}${cert.date ? ', ' + escapeHtml(cert.date) : ''}</div>
    `).join('\n')}
  </div>
  ` : ''}

  ${cv.projects && cv.projects.length > 0 ? `
  <div class="section">
    <h2>Projects</h2>
    ${cv.projects.map(proj => `
    <div class="project-entry">
      <div><strong>${escapeHtml(proj.name)}</strong>${proj.technologies && proj.technologies.length > 0 ? ' | ' + proj.technologies.map(t => escapeHtml(t)).join(', ') : ''}</div>
      <div>${escapeHtml(proj.description)}</div>
      ${proj.bullets && proj.bullets.length > 0 ? `
      <ul>
        ${proj.bullets.map(b => `<li>${escapeHtml(b)}</li>`).join('\n')}
      </ul>
      ` : ''}
    </div>
    `).join('\n')}
  </div>
  ` : ''}
</div>
</body>
</html>`;
  }

  private modernTemplate(cv: StructuredCV): string {
    // Modern template: slightly different heading styles, same single-column ATS-safe layout
    return this.classicTemplate(cv).replace(
      'border-bottom: 1pt solid #000;',
      'border-bottom: 2pt solid #333;'
    ).replace(
      'border-bottom: 1pt solid #000; padding-bottom: 8pt;',
      'border-bottom: 2pt solid #333; padding-bottom: 10pt;'
    );
  }

  private minimalTemplate(cv: StructuredCV): string {
    // Minimal template: no borders, more whitespace
    return this.classicTemplate(cv)
      .replace(/border-bottom: 1pt solid #000;/g, '')
      .replace('padding-bottom: 8pt;', 'padding-bottom: 12pt;')
      .replace('margin-bottom: 10pt;', 'margin-bottom: 14pt;');
  }

  private groupSkillsByCategory(skills: Array<{ name: string; category: string }>): Array<[string, Array<{ name: string; category: string }>]> {
    const grouped = new Map<string, Array<{ name: string; category: string }>>();
    for (const skill of skills) {
      const cat = skill.category || 'Other';
      const capCat = cat.charAt(0).toUpperCase() + cat.slice(1);
      if (!grouped.has(capCat)) grouped.set(capCat, []);
      grouped.get(capCat)!.push(skill);
    }
    return Array.from(grouped.entries());
  }
}

export const pdfGeneratorService = new PDFGeneratorService();
