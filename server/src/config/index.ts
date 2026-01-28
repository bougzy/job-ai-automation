import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/job-ai-automation',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  jwtSecret: process.env.JWT_SECRET || 'change-me-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  openaiModel: process.env.OPENAI_MODEL || 'gpt-4o',
  smtp: {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'noreply@jobai.app',
  },
  app: {
    maxDailyApplications: parseInt(process.env.MAX_DAILY_APPLICATIONS || '50', 10),
    jobFreshnessHours: 48,
    atsScoreThreshold: 60,
    maxConcurrentAutomations: 2,
    minDelayBetweenApplicationsMs: 30000,
    maxDelayBetweenApplicationsMs: 120000,
  },
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
};
