import express from 'express';
import { ok } from '../../utils/http.js';

const router = express.Router();

router.get('/health', (req, res) => {
  return ok(req, res, {
    websocket: 'ready',
    channels: ['session:{id}', 'user:{id}:alerts'],
  });
});

export default router;
