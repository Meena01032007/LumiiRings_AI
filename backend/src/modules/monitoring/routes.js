import express from 'express';
import { z } from 'zod';
import { createSession, updateSession } from '../../utils/inMemoryStore.js';
import { ok } from '../../utils/http.js';
import { validate } from '../../utils/validate.js';

const router = express.Router();

const startSchema = z.object({
  destinationText: z.string().min(1),
  destinationLat: z.number(),
  destinationLng: z.number(),
  expectedRoutePolyline: z.string().optional(),
});

const pingSchema = z.object({
  location: z.object({
    lat: z.number(),
    lng: z.number(),
    heading: z.number().optional(),
    speed: z.number().optional(),
    ts: z.number(),
  }),
  featureVector: z.array(z.number()).optional(),
  riskScore: z.number().min(0).max(1),
  riskLevel: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  battery: z.number().min(0).max(1).optional(),
  network: z.string().optional(),
});

router.post('/sessions/start', (req, res) => {
  const payload = validate(startSchema, req.body);
  const session = createSession(req.user.sub, payload);
  return ok(req, res, session, 201);
});

router.post('/sessions/:sessionId/ping', (req, res) => {
  const payload = validate(pingSchema, req.body);
  const updated = updateSession(req.params.sessionId, {
    lastPingAt: Date.now(),
    lastLocation: payload.location,
    lastRiskScore: payload.riskScore,
    lastRiskLevel: payload.riskLevel,
  });
  return ok(req, res, updated ?? { accepted: true });
});

router.post('/sessions/:sessionId/stop', (req, res) => {
  const session = updateSession(req.params.sessionId, {
    status: 'stopped',
    stoppedAt: Date.now(),
  });
  return ok(req, res, session ?? { accepted: true });
});

export default router;
