import { Router, type CookieOptions, type Response } from 'express';
import { env } from '../../config/env';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import { authLimiter, emailLimiter, twoFactorLimiter } from '../../middleware/rateLimit';
import { getProfile } from '../users/users.service';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  twoFactorLoginSchema,
  verifyEmailSchema,
} from './auth.schema';
import * as authService from './auth.service';

const REFRESH_COOKIE = 'rt';
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.isProd,
  sameSite: 'strict',
  path: '/api/v1/auth',
};

function setRefreshCookie(res: Response, token: string, maxAge: number) {
  res.cookie(REFRESH_COOKIE, token, { ...cookieOptions, maxAge });
}

type Issued = { refreshToken: string; refreshMaxAgeMs: number };
function sendSession<T extends Issued>(res: Response, { refreshToken, refreshMaxAgeMs, ...result }: T, status = 200) {
  setRefreshCookie(res, refreshToken, refreshMaxAgeMs);
  res.status(status).json(result);
}

export const authRouter = Router();

authRouter.post('/register', authLimiter, validate({ body: registerSchema }), async (req, res) => {
  sendSession(res, await authService.register(req, req.body), 201);
});

authRouter.post('/login', authLimiter, validate({ body: loginSchema }), async (req, res) => {
  const result = await authService.login(req, req.body);
  if (result.twoFactorRequired) {
    res.json({ twoFactorRequired: true, challengeToken: result.challengeToken });
    return;
  }
  sendSession(res, result);
});

authRouter.post('/login/2fa', twoFactorLimiter, validate({ body: twoFactorLoginSchema }), async (req, res) => {
  sendSession(res, await authService.completeTwoFactorLogin(req, req.body.challengeToken, req.body.code));
});

authRouter.post('/password/forgot', emailLimiter, validate({ body: forgotPasswordSchema }), async (req, res) => {
  authService.requestPasswordReset(req, req.body.email);
  res.status(204).end();
});

authRouter.post('/password/reset', authLimiter, validate({ body: resetPasswordSchema }), async (req, res) => {
  await authService.resetPassword(req, req.body.token, req.body.password);
  res.clearCookie(REFRESH_COOKIE, cookieOptions);
  res.status(204).end();
});

authRouter.post('/email/verify', authLimiter, validate({ body: verifyEmailSchema }), async (req, res) => {
  await authService.verifyEmail(req, req.body.token);
  res.status(204).end();
});

authRouter.post('/refresh', async (req, res) => {
  try {
    sendSession(res, await authService.refresh(req, req.cookies?.[REFRESH_COOKIE]));
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE, cookieOptions);
    throw err;
  }
});

authRouter.post('/logout', async (req, res) => {
  await authService.logout(req, req.cookies?.[REFRESH_COOKIE]);
  res.clearCookie(REFRESH_COOKIE, cookieOptions);
  res.status(204).end();
});

authRouter.get('/me', authenticate, async (req, res) => {
  res.json({ user: await getProfile(req.user!.id) });
});
