import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env';
import { logger } from './logger';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

let transport: Transporter | null | undefined;

function getTransport() {
  if (transport === undefined) transport = env.SMTP_URL ? nodemailer.createTransport(env.SMTP_URL) : null;
  return transport;
}

/** Best effort: failures are logged and never break the request that triggered the email. */
export async function sendMail(mail: Mail): Promise<boolean> {
  const t = getTransport();
  if (!t) {
    // Development convenience so reset/verification links can be used without SMTP. Never in production logs.
    if (env.NODE_ENV === 'development') logger.info({ to: mail.to, subject: mail.subject, text: mail.text }, 'Email (SMTP not configured)');
    else if (env.isProd) logger.warn({ subject: mail.subject }, 'SMTP_URL not configured; email not sent');
    return false;
  }
  try {
    await t.sendMail({ from: env.MAIL_FROM, ...mail });
    return true;
  } catch (err) {
    logger.error({ err, subject: mail.subject }, 'Failed to send email');
    return false;
  }
}
