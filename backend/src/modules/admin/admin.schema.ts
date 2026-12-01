import { z } from 'zod';
import { PLUS_MAX_PRICE, PLUS_MIN_PRICE } from '../plus/plus';

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

export const listUsersQuery = z.object({
  ...pagination,
  role: z.enum(['USER', 'PSYCHOLOGIST', 'ADMIN']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  q: z.string().trim().max(100).optional(),
});

export const userStatusSchema = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']) });

export const plusPriceSchema = z.object({
  price: z
    .number()
    .int()
    .min(PLUS_MIN_PRICE, `Harga minimal Rp${PLUS_MIN_PRICE.toLocaleString('id-ID')}`)
    .max(PLUS_MAX_PRICE, `Harga maksimal Rp${PLUS_MAX_PRICE.toLocaleString('id-ID')}`),
});

export const incidentListQuery = z.object({
  ...pagination,
  status: z.enum(['OPEN', 'ACKNOWLEDGED', 'RESOLVED']).optional(),
});

export const incidentUpdateSchema = z.object({ status: z.enum(['ACKNOWLEDGED', 'RESOLVED']) });

export const auditListQuery = z.object({
  ...pagination,
  action: z
    .string()
    .regex(/^[a-z_.]{1,60}$/)
    .optional(),
  actorId: z.string().uuid().optional(),
});

export const pageQuery = z.object(pagination);
