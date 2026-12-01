import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { parsedParams, parsedQuery, validate } from '../../middleware/validate';
import { decorSchema, noteParams, noteSchema, randomQuery } from './gratitude.schema';
import * as gratitude from './gratitude.service';

const noteId = (res: Parameters<typeof parsedParams>[0]) => parsedParams<typeof noteParams>(res).id;

// "Toples Bersyukur": a private gratitude journal, readable only by the user who wrote it.
export const gratitudeRouter = Router();
gratitudeRouter.use(authenticate, requireRole('USER'));

gratitudeRouter.get('/jar', async (req, res) => {
  res.json(await gratitude.getJar(req.user!.id));
});

gratitudeRouter.put('/decor', validate({ body: decorSchema }), async (req, res) => {
  res.json(await gratitude.saveDecor(req.user!.id, req.body));
});

gratitudeRouter.post('/notes', validate({ body: noteSchema }), async (req, res) => {
  res.status(201).json(await gratitude.createNote(req, req.user!.id, req.body));
});

// Declared before /notes/:id so "random" is not parsed as an id.
gratitudeRouter.get('/notes/random', validate({ query: randomQuery }), async (req, res) => {
  res.json({ note: await gratitude.randomNote(req.user!.id, parsedQuery<typeof randomQuery>(res).exclude) });
});

gratitudeRouter.get('/notes/:id', validate({ params: noteParams }), async (req, res) => {
  res.json({ note: await gratitude.getNote(req.user!.id, noteId(res)) });
});

gratitudeRouter.delete('/notes/:id', validate({ params: noteParams }), async (req, res) => {
  await gratitude.deleteNote(req, req.user!.id, noteId(res));
  res.status(204).end();
});
