import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { authGuard } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestContext } from './middleware/requestContext.js';

import authRoutes from './modules/auth/routes.js';
import usersRoutes from './modules/users/routes.js';
import contactsRoutes from './modules/contacts/routes.js';
import monitoringRoutes from './modules/monitoring/routes.js';
import alertsRoutes from './modules/alerts/routes.js';
import sosRoutes from './modules/sos/routes.js';
import liveRoute from './modules/sos/liveRoute.js';
import realtimeRoutes from './modules/realtime/routes.js';

console.log('[Startup] APP.JS LOADED');

const app = express();

app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));
app.use(requestContext);

// Task 12: Incoming Request Logging Middleware
app.use((req, _res, next) => {
  console.log(`[REQUEST] ${req.method} ${req.originalUrl}`);
  if (req.method !== 'GET') {
    try {
      console.log('[REQUEST BODY]:', JSON.stringify(req.body ?? {}, null, 2));
    } catch (_) {}
  }
  next();
});

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Task 15: Version debug endpoint
const versionHandler = (_req, res) => {
  res.json({
    version: '2026-07-26',
    commit: 'a3b6293',
    branch: 'main',
    render: 'running latest deployment',
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
};
app.get('/version', versionHandler);
app.get('/api/v1/version', versionHandler);

// Public live tracking route
app.use('/live', liveRoute);

// Task 7: Auth routes registration
console.log('[Startup] AUTH ROUTES REGISTERED');
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/realtime', realtimeRoutes);

// Protected user modules
app.use('/api/v1/users', authGuard, usersRoutes);
app.use('/api/v1/contacts', authGuard, contactsRoutes);
app.use('/api/v1/monitoring', authGuard, monitoringRoutes);
app.use('/api/v1/alerts', authGuard, alertsRoutes);

// Task 7: SOS routes registration
console.log('[Startup] SOS ROUTES REGISTERED');
app.use('/api/v1/sos', sosRoutes);
app.use('/api/sos', sosRoutes);

// Helper for route printing
export function logAllRoutes() {
  console.log('\n==========================================================');
  console.log('[Startup] REGISTERED EXPRESS ROUTES AUDIT');
  console.log('==========================================================');
  console.log('  • GET     /health');
  console.log('  • GET     /version');
  console.log('  • GET     /api/v1/version');
  console.log('  • POST    /api/v1/auth/login');
  console.log('  • POST    /api/v1/auth/phone/send-otp');
  console.log('  • POST    /api/v1/auth/phone/verify-otp');
  console.log('  • POST    /api/v1/auth/telegram/send-otp');
  console.log('  • POST    /api/v1/auth/telegram/verify-otp');
  console.log('  • GET     /api/v1/users/me');
  console.log('  • PUT     /api/v1/users/me');
  console.log('  • GET     /api/v1/contacts/me/contacts');
  console.log('  • POST    /api/v1/contacts/me/contacts');
  console.log('  • POST    /api/v1/monitoring/sessions/start');
  console.log('  • POST    /api/v1/monitoring/sessions/:id/ping');
  console.log('  • POST    /api/v1/monitoring/sessions/:id/stop');
  console.log('  • POST    /api/v1/alerts/manual-sos');
  console.log('  • POST    /api/v1/alerts/sos');
  console.log('  • POST    /api/v1/sos/start');
  console.log('  • POST    /api/v1/sos/chunk');
  console.log('  • POST    /api/v1/sos/location');
  console.log('  • POST    /api/v1/sos/stop');
  console.log('  • POST    /api/v1/sos/send-telegram');
  console.log('==========================================================\n');
}

// Error handlers
app.use(notFoundHandler);
app.use(errorHandler);

export default app;