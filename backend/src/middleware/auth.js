import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function authGuard(req, res, next) {
  const authHeader = req.header('authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Missing token' },
      requestId: req.requestId,
    });
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    req.user = decoded;
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Invalid token' },
      requestId: req.requestId,
    });
  }
}

/**
 * Internal guard for SOS routes called directly from the mobile app.
 * Accepts either:
 *   1. A valid JWT Bearer token (same as authGuard), OR
 *   2. An x-internal-key header matching INTERNAL_API_KEY, with x-user-id header.
 */
export function internalGuard(req, res, next) {
  // 1. Try internal API key first (supports mobile SOS routes that include both
  //    a Supabase Bearer token AND x-internal-key header).
  const internalKey = req.header('x-internal-key');
  const userId = req.header('x-user-id') || 'anonymous';

  console.log(`[DEBUG] internalGuard: internalKey='${internalKey}', env.INTERNAL_API_KEY='${env.INTERNAL_API_KEY}', match=${internalKey === env.INTERNAL_API_KEY}`);

  if (internalKey && internalKey === env.INTERNAL_API_KEY) {
    req.user = { sub: userId };
    return next();
  }

  // 2. Fall back to verifying a local JWT Bearer token (for dashboard / other clients).
  const authHeader = req.header('authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (token) {
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET);
      req.user = decoded;
      return next();
    } catch {
      // Token present but invalid — fall through to 401.
    }
  }

  return res.status(401).json({
    success: false,
    error: { code: 'UNAUTHORIZED', message: 'Invalid token' },
    requestId: req.requestId,
  });
}
