import 'express-async-errors';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { config } from './config';
import routes from './routes';
import { errorHandler } from './middleware/errorHandler';
import { startAgentScheduler } from './agents';
import { logger } from './utils/logger';

const app = express();

// ─── Middleware ───
app.use(helmet());
app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(express.json({ limit: '5mb' }));
app.use(morgan('short'));

// Rate limiting
app.use('/api/', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  message: { error: 'Too many requests' },
}));

// ─── Routes ───
app.use('/api', routes);

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── Error handler ───
app.use(errorHandler);

// ─── Start ───
async function start() {
  try {
    await mongoose.connect(config.mongoUri);
    logger.info('Connected to MongoDB');

    app.listen(config.port, () => {
      logger.info(`Server running on port ${config.port}`);
    });

    // Start the agent scheduler for auto-apply pipeline
    startAgentScheduler();
  } catch (error) {
    logger.error('Failed to start server', { error });
    process.exit(1);
  }
}

start();
