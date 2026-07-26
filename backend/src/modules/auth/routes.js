import express from 'express';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { validate } from '../../utils/validate.js';
import { fail, ok } from '../../utils/http.js';
import { assertTelegramConfigured, sendTelegramMessage } from '../../utils/telegram.js';

const router = express.Router();
const OTP_EXPIRES_IN_MS = 5 * 60 * 1000;
const OTP_EXPIRES_IN_SEC = OTP_EXPIRES_IN_MS / 1000;
const OTP_REQUEST_WINDOW_MS = 15 * 60 * 1000;
const OTP_REQUEST_LIMIT = 3;
const OTP_VERIFY_FAILURE_LIMIT = 5;
const OTP_VERIFY_LOCK_MS = 15 * 60 * 1000;
const PHONE_REGEX = /^\+?[1-9]\d{5,14}$/;

const loginSchema = z.object({
  phone: z.string().trim().regex(PHONE_REGEX, 'Phone number must be 6 to 15 digits and may start with +'),
  name: z.string().min(1),
});

const sendOtpSchema = z.object({
  phone: z.string().trim().regex(PHONE_REGEX, 'Phone number must be 6 to 15 digits and may start with +'),
});

const verifyOtpSchema = z.object({
  phone: z.string().trim().regex(PHONE_REGEX, 'Phone number must be 6 to 15 digits and may start with +'),
  otp: z.string().regex(/^\d{6}$/, 'OTP must be exactly 6 digits'),
  name: z.string().min(1),
});

const sendTelegramOtpSchema = z.object({
  chatId: z.coerce.string().trim().min(1),
});

const verifyTelegramOtpSchema = z.object({
  chatId: z.coerce.string().trim().min(1),
  otp: z.string().regex(/^\d{6}$/),
  name: z.string().trim().min(1).optional(),
});

const otpStore = new Map();
const telegramOtpStore = new Map();
const otpRequestStore = new Map();
const otpFailureStore = new Map();

function createOtp() {
  return String(randomInt(100000, 1000000));
}

function hashOtp(channel, otp) {
  return createHmac('sha256', env.JWT_SECRET).update(`${channel}:${otp}`).digest('hex');
}

function otpMatches(expectedHash, suppliedHash) {
  const expected = Buffer.from(expectedHash ?? '', 'hex');
  const supplied = Buffer.from(suppliedHash ?? '', 'hex');
  return expected.length === supplied.length && expected.length > 0 && timingSafeEqual(expected, supplied);
}

function logSecurityEvent(event, data) {
  // eslint-disable-next-line no-console
  console.info(`[security] ${event}`, {
    ...data,
    timestamp: new Date().toISOString(),
  });
}

function cleanupExpiredOtp(store, key, requestId) {
  const record = store.get(key);
  if (record?.expiresAt && record.expiresAt <= Date.now()) {
    store.delete(key);
    logSecurityEvent('otp.expired_cleanup', { key, requestId });
    return true;
  }
  return false;
}

function assertOtpRequestAllowed(key, requestId) {
  const now = Date.now();
  const recentRequests = (otpRequestStore.get(key) ?? []).filter((timestamp) => now - timestamp < OTP_REQUEST_WINDOW_MS);

  if (recentRequests.length >= OTP_REQUEST_LIMIT) {
    logSecurityEvent('otp.request_rate_limited', { key, requestId });
    const err = new Error('Too many OTP requests. Please try again later.');
    err.statusCode = 429;
    err.code = 'OTP_RATE_LIMITED';
    throw err;
  }
}

function recordOtpRequest(key) {
  const now = Date.now();
  const recentRequests = (otpRequestStore.get(key) ?? []).filter((timestamp) => now - timestamp < OTP_REQUEST_WINDOW_MS);

  recentRequests.push(now);
  otpRequestStore.set(key, recentRequests);
}

function getVerificationLock(key) {
  const record = otpFailureStore.get(key);
  if (!record?.lockedUntil) return null;

  if (record.lockedUntil <= Date.now()) {
    otpFailureStore.delete(key);
    return null;
  }

  return record.lockedUntil;
}

function recordVerificationFailure(key, requestId, reason) {
  const now = Date.now();
  const record = otpFailureStore.get(key) ?? { failures: 0, lockedUntil: null };
  const failures = record.failures + 1;
  const lockedUntil = failures >= OTP_VERIFY_FAILURE_LIMIT ? now + OTP_VERIFY_LOCK_MS : null;

  otpFailureStore.set(key, { failures, lockedUntil });
  logSecurityEvent('otp.verify_failed', { key, requestId, reason, failures, locked: Boolean(lockedUntil) });
}

function clearVerificationFailures(key) {
  otpFailureStore.delete(key);
}

router.post('/login', (req, res) => {
  console.log('\n[AUTH LOGIN] Incoming request to /api/v1/auth/login');
  console.log('[AUTH LOGIN] Headers:', JSON.stringify(req.headers, null, 2));
  console.log('[AUTH LOGIN] Request body:', JSON.stringify(req.body, null, 2));
  try {
    const payload = validate(loginSchema, req.body);
    console.log('[AUTH LOGIN] Validation successful for phone:', payload.phone);
    const userId = payload.phone;
    const token = jwt.sign({ sub: userId, phone: payload.phone }, env.JWT_SECRET, {
      expiresIn: '7d',
    });
    console.log('[AUTH LOGIN] Generated JWT token successfully for user:', userId);
    return ok(req, res, { token, user: { id: userId, name: payload.name, phone: payload.phone } });
  } catch (err) {
    console.error('[AUTH LOGIN] ❌ Login error:', err?.message || err);
    throw err;
  }
});

router.post('/phone/send-otp', async (req, res, next) => {
  try {
    const payload = validate(sendOtpSchema, req.body);
    const otp = createOtp();
    const key = `phone:${payload.phone}`;
    const cleanPhone = payload.phone.replace(/^\+/, '');
    const isChatId = /^\d{8,15}$/.test(cleanPhone);
    let targetChatId = isChatId ? cleanPhone : env.TELEGRAM_AUTH_CHAT_ID;
    assertTelegramConfigured();
    assertOtpRequestAllowed(key, req.requestId);
    cleanupExpiredOtp(otpStore, payload.phone, req.requestId);

    otpStore.set(payload.phone, {
      otpHash: hashOtp(key, otp),
      expiresAt: Date.now() + OTP_EXPIRES_IN_MS,
    });
    logSecurityEvent('otp.generated', { key, delivery: 'telegram', requestId: req.requestId });

    try {
      try {
        await sendTelegramMessage(
          targetChatId,
          `Your Lumiiring verification code for ${payload.phone} is ${otp}. It expires in 5 minutes.`
        );
      } catch (err) {
        if (targetChatId !== env.TELEGRAM_AUTH_CHAT_ID) {
          logSecurityEvent('otp.custom_chat_failed_fallback', { key, failedChatId: targetChatId, error: err.message });
          targetChatId = env.TELEGRAM_AUTH_CHAT_ID;
          await sendTelegramMessage(
            targetChatId,
            `Your Lumiiring verification code for ${payload.phone} is ${otp}. It expires in 5 minutes.`
          );
        } else {
          throw err;
        }
      }
      recordOtpRequest(key);
    } catch (err) {
      otpStore.delete(payload.phone);
      logSecurityEvent('otp.delivery_failed', { key, requestId: req.requestId, reason: err.code ?? err.message });
      throw err;
    }

    return ok(req, res, {
      sent: true,
      delivery: 'telegram',
      telegramBot: env.TELEGRAM_BOT_USERNAME,
      chatId: targetChatId,
      expiresInSec: OTP_EXPIRES_IN_SEC,
      ...(env.NODE_ENV === 'development' ? { debugOtp: otp } : {}),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/phone/verify-otp', (req, res) => {
  const payload = validate(verifyOtpSchema, req.body);
  const key = `phone:${payload.phone}`;
  const lockedUntil = getVerificationLock(key);

  if (lockedUntil) {
    logSecurityEvent('otp.verify_locked', { key, requestId: req.requestId });
    return fail(req, res, 'OTP_VERIFY_LOCKED', 'Too many failed OTP attempts. Please try again later.', 429);
  }

  const expired = cleanupExpiredOtp(otpStore, payload.phone, req.requestId);
  const record = otpStore.get(payload.phone);
  const otpHash = hashOtp(key, payload.otp);

  if (!record || expired || !otpMatches(record.otpHash, otpHash)) {
    recordVerificationFailure(key, req.requestId, expired ? 'expired' : 'invalid');
    return fail(req, res, 'OTP_INVALID', 'OTP is invalid or expired');
  }

  otpStore.delete(payload.phone);
  clearVerificationFailures(key);
  logSecurityEvent('otp.verify_success', { key, requestId: req.requestId });
  const token = jwt.sign({ sub: payload.phone, phone: payload.phone }, env.JWT_SECRET, {
    expiresIn: '7d',
  });

  return ok(req, res, {
    verified: true,
    token,
    user: { id: payload.phone, name: payload.name, phone: payload.phone },
  });
});

router.post('/telegram/send-otp', async (req, res, next) => {
  try {
    const payload = validate(sendTelegramOtpSchema, req.body);
    const otp = createOtp();
    const key = `telegram:${payload.chatId}`;
    assertTelegramConfigured();
    assertOtpRequestAllowed(key, req.requestId);
    cleanupExpiredOtp(telegramOtpStore, key, req.requestId);

    telegramOtpStore.set(key, {
      otpHash: hashOtp(key, otp),
      expiresAt: Date.now() + OTP_EXPIRES_IN_MS,
    });
    logSecurityEvent('otp.generated', { key, delivery: 'telegram', requestId: req.requestId });

    try {
      await sendTelegramMessage(payload.chatId, `Your Lumiiring verification code is ${otp}. It expires in 5 minutes.`);
      recordOtpRequest(key);
    } catch (err) {
      telegramOtpStore.delete(key);
      logSecurityEvent('otp.delivery_failed', { key, requestId: req.requestId, reason: err.code ?? err.message });
      throw err;
    }

    return ok(req, res, {
      sent: true,
      expiresInSec: OTP_EXPIRES_IN_SEC,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/telegram/verify-otp', (req, res) => {
  const payload = validate(verifyTelegramOtpSchema, req.body);
  const key = `telegram:${payload.chatId}`;
  const lockedUntil = getVerificationLock(key);

  if (lockedUntil) {
    logSecurityEvent('otp.verify_locked', { key, requestId: req.requestId });
    return fail(req, res, 'OTP_VERIFY_LOCKED', 'Too many failed OTP attempts. Please try again later.', 429);
  }

  const expired = cleanupExpiredOtp(telegramOtpStore, key, req.requestId);
  const record = telegramOtpStore.get(key);
  const otpHash = hashOtp(key, payload.otp);

  if (!record || expired || !otpMatches(record.otpHash, otpHash)) {
    recordVerificationFailure(key, req.requestId, expired ? 'expired' : 'invalid');
    return fail(req, res, 'OTP_INVALID', 'OTP is invalid or expired');
  }

  telegramOtpStore.delete(key);
  clearVerificationFailures(key);
  logSecurityEvent('otp.verify_success', { key, requestId: req.requestId });
  const userId = payload.chatId;
  const token = jwt.sign({ sub: userId, telegramChatId: payload.chatId }, env.JWT_SECRET, {
    expiresIn: '7d',
  });

  return ok(req, res, {
    verified: true,
    token,
    user: {
      id: userId,
      name: payload.name ?? 'Telegram user',
      telegramChatId: payload.chatId,
    },
  });
});

export default router;
