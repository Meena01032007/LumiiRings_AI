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

const app = express();

app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));
app.use(requestContext);

// Debug logger
app.use((req, _res, next) => {
  console.log(`[Backend] Incoming request: ${req.method} ${req.originalUrl}`);
  if (req.method !== 'GET') {
    console.log('[Backend] Request body:', JSON.stringify(req.body ?? {}, null, 2));
  }
  next();
});

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Public route
app.use('/live', liveRoute);

// Auth routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/realtime', realtimeRoutes);

// Protected user modules
app.use('/api/v1/users', authGuard, usersRoutes);
app.use('/api/v1/contacts', authGuard, contactsRoutes);
app.use('/api/v1/monitoring', authGuard, monitoringRoutes);
app.use('/api/v1/alerts', authGuard, alertsRoutes);

// ✅ FIXED: SOS MUST BE ACCESSIBLE BY MOBILE APP
app.use('/api/v1/sos', sosRoutes);
app.use('/api/sos', sosRoutes);

// Error handlers
app.use(notFoundHandler);
app.use(errorHandler);

export default app;