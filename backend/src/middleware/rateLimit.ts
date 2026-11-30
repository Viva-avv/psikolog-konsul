import rateLimit from 'express-rate-limit';
import { verifyTwoFactorChallenge } from '../lib/jwt';

const message = { error: { code: 'RATE_LIMITED', message: 'Terlalu banyak permintaan, coba lagi nanti' } };

export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message,
});

export const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message,
});

// Per-user limit; must be mounted after `authenticate`.
export const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `ai:${req.user!.id}`,
  message,
});

// Emails (password reset, verification): every request counts, since the response is always a success.
export const emailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message,
});

/** Failed two-step codes per account (not only per IP), so a distributed guess at 6 digits stays bounded. */
export const twoFactorLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    try {
      return `2fa:${verifyTwoFactorChallenge(String(req.body?.challengeToken ?? ''))}`;
    } catch {
      return `2fa-ip:${req.ip}`;
    }
  },
  message,
});
