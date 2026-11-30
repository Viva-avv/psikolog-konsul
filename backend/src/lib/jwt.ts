import jwt, { type SignOptions } from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { env } from '../config/env';

const ISSUER = 'psikolog-api';
const AUDIENCE = 'psikolog-web';

export interface AccessTokenPayload {
  sub: string;
  role: Role;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.ACCESS_TOKEN_TTL as SignOptions['expiresIn'],
    issuer: ISSUER,
    audience: AUDIENCE,
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ['HS256'],
    issuer: ISSUER,
    audience: AUDIENCE,
  });
  if (typeof decoded === 'string' || !decoded.sub || !decoded.role) {
    throw new Error('Invalid token payload');
  }
  return { sub: decoded.sub, role: decoded.role as Role };
}

// Issued after a correct password when two-step verification is on. Different audience, so it can never be used
// as an access token.
const CHALLENGE_AUDIENCE = 'psikolog-2fa';

export function signTwoFactorChallenge(userId: string): string {
  return jwt.sign({}, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: userId,
    expiresIn: '5m',
    issuer: ISSUER,
    audience: CHALLENGE_AUDIENCE,
  });
}

export function verifyTwoFactorChallenge(token: string): string {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ['HS256'],
    issuer: ISSUER,
    audience: CHALLENGE_AUDIENCE,
  });
  if (typeof decoded === 'string' || !decoded.sub) throw new Error('Invalid challenge');
  return decoded.sub;
}
