import express from 'express';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import path from 'path';
import cors from 'cors';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';
import { pool } from './config/database.js';
import authRoutes from './routes/auth.js';
import assessmentRoutes from './routes/assessments.js';
import reportRoutes from './routes/reports.js';
import paymentRoutes from './routes/payments.js';
import consultationRoutes from './routes/consultations.js';
import schoolRoutes from './routes/schools.js';
import adminRoutes from './routes/admin.js';
import settingsRoutes from './routes/settings.js';
import ssbRoutes from './routes/ssb.js';
import { createCareerRouter } from './routes/career.js';
import { runWatch } from './utils/examWatch.js';
import { createMasterRouter } from './routes/master.js';
import { createChatRouter } from './routes/chat.js';
import { createOpsRouter } from './routes/ops.js';
import { backfillStudentCodes } from './utils/studentId.js';
import { backfillSchoolPlans } from './routes/careerAccounts.js';
import { runRetention } from './utils/retention.js';
// NOTE: routes/wellness.js is retired dead code from an earlier attempt at
// this app (parallel scoring flow against tables that were never migrated).
// It's intentionally not mounted below. Safe to delete the file entirely.

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Railway sits behind a proxy and sets X-Forwarded-For; without this,
// express-rate-limit throws ERR_ERL_UNEXPECTED_X_FORWARDED_FOR on every request.
app.set('trust proxy', 1);

// Middleware
app.use(express.json({ limit: '16mb' }));
app.use(express.urlencoded({ limit: '16mb', extended: true }));

// CORS configuration
const corsOptions = {
  origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3000'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization']
};
app.use(cors(corsOptions));

// Serve static files from public folder (HTML assessment). `index: false`
// stops express.static from auto-serving public/index.html for bare "/"
// requests (its default behavior) — the root route below now sends the
// two-path welcome.html instead. Named files (/index.html, /ssb.html,
// /admin.html, /welcome.html, etc.) are unaffected and still served
// normally by the static middleware.
// Images and fonts rarely change: let browsers keep them for a day. Pages and scripts are re-checked on every visit (a cheap 304 when unchanged).
app.use(express.static(path.join(__dirname, '../public'), { index: false, setHeaders: (res, file) => { if (/\.(png|jpe?g|webp|gif|svg|ico|woff2?)$/i.test(file)) res.setHeader('Cache-Control', 'public, max-age=86400'); } }));
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/welcome.html'));
});

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.'
});
// The Learning Curve school activity has ~2,000 students sharing ONE school IP, so it
// is exempt from this 100-per-15-min limit; routes/career.js has its own, much higher, guards.
// Staff screens (leads sheet, assigning, admin, chat, ops) make many calls and are behind a login, so they are exempt too.
// Login (/auth), public forms and payments keep the limit.
const NO_LIMIT = ['/career/', '/master/', '/admin/', '/ops/', '/chat/'];
app.use('/api/', (req, res, next) => (NO_LIMIT.some(p => req.path.startsWith(p)) ? next() : limiter(req, res, next)));

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV
  });
});

// Database connection test
app.get('/api/system', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({
      status: 'ok',
      database: 'connected',
      timestamp: result.rows[0].now
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      database: 'disconnected',
      error: error.message
    });
  }
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/assessments', assessmentRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/consultations', consultationRoutes);
app.use('/api/schools', schoolRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/ssb', ssbRoutes);
app.use('/api/career', createCareerRouter(pool));
app.use('/api/master', createMasterRouter(pool));
app.use('/api/chat', createChatRouter(pool));
app.use('/api/ops', createOpsRouter(pool));

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// Helper function to parse DATABASE_URL and display connection info
const getDatabaseDisplay = () => {
  const dbUrl = process.env.DATABASE_URL;
  if (dbUrl) {
    try {
      const url = new URL(dbUrl);
      const host = url.hostname;
      const database = url.pathname.replace('/', '');
      return `${database}@${host}`;
    } catch (e) {
      return 'DATABASE_URL (connected)';
    }
  }
  return `${process.env.DB_NAME || 'unknown'}@${process.env.DB_HOST || 'localhost'}`;
};

// Start server
app.listen(PORT, () => {
  console.log(`✅ Backend API running on http://localhost:${PORT}`);
  console.log(`📡 Environment: ${process.env.NODE_ENV}`);
  console.log(`🗄️  Database: ${getDatabaseDisplay()}`);
  // Student IDs for anyone who has none yet, and the School plan for school-link students who joined before plans existed
  if (process.env.NODE_ENV !== 'test') {
    setTimeout(() => backfillStudentCodes(pool).then(() => backfillSchoolPlans(pool)).catch(e => console.error('backfill:', e.message)), 5000);
    // Automatic clean-up, once a day: students on hold for 2 months lose their answers and login (contact details and payments stay); idle accounts go dormant
    // Live check of the official exam websites: switched off unless EXAM_WATCH_ON is set (many official sites block automatic visits)
    if (process.env.EXAM_WATCH_ON) {
      const wtick = () => runWatch(pool).then(r => { if (!r.skipped) console.log(`Exam watch: ${r.checked} checked, ${r.unreachable} unreachable, ${r.changed} changed`); }).catch(e => console.error('exam-watch:', e.message));
      setTimeout(wtick, 240000); setInterval(wtick, 24 * 3600e3);
    }
    if (!process.env.RETENTION_OFF) {
      const tick = () => runRetention(pool).then(r => { if (r.purged.length || r.archived.length) console.log(`Retention: ${r.purged.length} cleared, ${r.archived.length} dormant`); }).catch(e => console.error('retention:', e.message));
      setTimeout(tick, 120000); setInterval(tick, 24 * 3600e3);
    }
  }
});

export default app;
