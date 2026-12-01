import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middleware/auth';
import { parsedParams, validate } from '../../middleware/validate';
import * as plus from './plus.service';

const purchaseParams = z.object({ id: z.string().uuid() });

// "Ruang Pulih Plus", managed from Profil → Ruang Pulih Plus.
export const plusRouter = Router();
plusRouter.use(authenticate, requireRole('USER'));

plusRouter.get('/', async (req, res) => {
  res.json({ plus: await plus.getStatus(req.user!.id) });
});

plusRouter.post('/checkout', async (req, res) => {
  res.json(await plus.startCheckout(req, req.user!.id));
});

plusRouter.post('/purchases/:id/sync', validate({ params: purchaseParams }), async (req, res) => {
  res.json({ plus: await plus.syncPurchase(req.user!.id, parsedParams<typeof purchaseParams>(res).id) });
});
