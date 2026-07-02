import express from 'express';
import { z } from 'zod';
import { getUser, upsertUser } from '../../utils/inMemoryStore.js';
import { ok } from '../../utils/http.js';
import { validate } from '../../utils/validate.js';

const router = express.Router();

const updateUserSchema = z.object({
  name: z.string().min(1),
  phone: z.string().min(6),
});

router.get('/me', (req, res) => {
  const userId = req.user.sub;
  return ok(req, res, getUser(userId));
});

router.put('/me', (req, res) => {
  const payload = validate(updateUserSchema, req.body);
  const userId = req.user.sub;
  return ok(req, res, upsertUser(userId, payload));
});

export default router;
