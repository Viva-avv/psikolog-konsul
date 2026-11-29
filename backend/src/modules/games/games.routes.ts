import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { sessionSchema } from './games.schema';
import * as games from './games.service';

export const gamesRouter = Router();
gamesRouter.use(authenticate, requireRole('USER'));

gamesRouter.get('/overview', async (req, res) => {
  res.json(await games.overview(req.user!.id));
});

gamesRouter.post('/sessions', validate({ body: sessionSchema }), async (req, res) => {
  res.status(201).json(await games.recordSession(req, req.user!.id, req.body));
});
