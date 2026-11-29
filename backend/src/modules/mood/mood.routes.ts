import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { aiLimiter } from '../../middleware/rateLimit';
import { parsedParams, parsedQuery, validate } from '../../middleware/validate';
import { dateParams, entrySchema, insightSchema, rangeQuery } from './mood.schema';
import * as mood from './mood.service';

const date = (res: Parameters<typeof parsedParams>[0]) => parsedParams<typeof dateParams>(res).date;
const days = (res: Parameters<typeof parsedQuery>[0]) => parsedQuery<typeof rangeQuery>(res).days;

export const moodRouter = Router();
moodRouter.use(authenticate, requireRole('USER'));

moodRouter.get('/summary', validate({ query: rangeQuery }), async (req, res) => {
  res.json(await mood.summary(req.user!.id, days(res)));
});

moodRouter.post('/insight', aiLimiter, validate({ body: insightSchema }), async (req, res) => {
  res.json(await mood.insight(req.user!.id, req.body.days));
});

moodRouter.get('/entries', validate({ query: rangeQuery }), async (req, res) => {
  res.json({ items: await mood.listEntries(req.user!.id, days(res)) });
});

moodRouter.get('/entries/:date', validate({ params: dateParams }), async (req, res) => {
  res.json({ entry: await mood.getEntry(req.user!.id, date(res)) });
});

moodRouter.put('/entries/:date', validate({ params: dateParams, body: entrySchema }), async (req, res) => {
  res.json(await mood.saveEntry(req, req.user!.id, date(res), req.body));
});

moodRouter.delete('/entries/:date', validate({ params: dateParams }), async (req, res) => {
  await mood.deleteEntry(req, req.user!.id, date(res));
  res.status(204).end();
});

moodRouter.post('/entries/:date/reflection', aiLimiter, validate({ params: dateParams }), async (req, res) => {
  res.json(await mood.reflect(req.user!.id, date(res)));
});
