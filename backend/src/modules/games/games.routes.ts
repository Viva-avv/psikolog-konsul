import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { outfitSchema, purchaseSchema, sessionSchema } from './games.schema';
import * as games from './games.service';
import * as wardrobe from './wardrobe.service';

export const gamesRouter = Router();
gamesRouter.use(authenticate, requireRole('USER'));

gamesRouter.get('/overview', async (req, res) => {
  res.json(await games.overview(req.user!.id));
});

gamesRouter.post('/sessions', validate({ body: sessionSchema }), async (req, res) => {
  res.status(201).json(await games.recordSession(req, req.user!.id, req.body));
});

// "Dandani Kodo" dress-up game.
gamesRouter.get('/wardrobe', async (req, res) => {
  res.json(await wardrobe.getWardrobe(req.user!.id));
});

gamesRouter.put('/wardrobe/outfit', validate({ body: outfitSchema }), async (req, res) => {
  res.json(await wardrobe.saveOutfit(req.user!.id, req.body));
});

gamesRouter.post('/wardrobe/purchase', validate({ body: purchaseSchema }), async (req, res) => {
  res.json(await wardrobe.purchase(req.user!.id, req.body.item));
});

gamesRouter.post('/wardrobe/gift', async (req, res) => {
  res.json(await wardrobe.claimGift(req.user!.id));
});
