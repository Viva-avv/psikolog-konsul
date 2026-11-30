import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireClientDataClearance, requireRole } from '../../middleware/auth';
import { parsedParams, parsedQuery, validate } from '../../middleware/validate';
import { detectFileType, documentUpload } from '../../middleware/upload';
import { listForPsychologist } from '../bookings/bookings.service';
import { bookingListQuery } from '../bookings/bookings.schema';
import { listAvailableSoon } from '../ai/recommendation';
import {
  accessLogQuery,
  createRateSchema,
  createSlotsSchema,
  dateRangeQuery,
  documentSchema,
  goalsSchema,
  idParams,
  listPsychologistsQuery,
  openSlotsSchema,
  practiceHoursSchema,
  profileSchema,
  servicesSchema,
  timeOffSchema,
  updateRateSchema,
} from './psychologists.schema';
import * as service from './psychologists.service';
import * as rates from './rates.service';
import * as schedule from './schedule.service';
import * as workspace from './workspace.service';
import { setOwnServices } from './verification.service';

const clientParams = z.object({ clientId: z.string().uuid() });

export const specializationsRouter = Router();

specializationsRouter.get('/', async (_req, res) => {
  res.json({ items: await service.listSpecializations() });
});

export const psychologistsRouter = Router();

// ----- Self-service routes (must be registered before "/:id") -----
// Profile, licences, and schedule are open to every psychologist so new accounts can complete them while waiting.
const me = Router();
me.use(authenticate, requireRole('PSYCHOLOGIST'));

me.get('/profile', async (req, res) => {
  res.json({ profile: await service.getOwnProfile(req.user!.id) });
});

me.put('/profile', validate({ body: profileSchema }), async (req, res) => {
  res.json({ profile: await service.updateOwnProfile(req, req.user!.id, req.body) });
});

me.put('/services', validate({ body: servicesSchema }), async (req, res) => {
  await setOwnServices(req, req.user!.id, req.body.types);
  res.json({ profile: await service.getOwnProfile(req.user!.id) });
});

me.get('/rates', async (req, res) => {
  res.json(await rates.listOwnRates(req.user!.id));
});

me.post('/rates', validate({ body: createRateSchema }), async (req, res) => {
  res.status(201).json(await rates.createRate(req, req.user!.id, req.body));
});

me.patch('/rates/:id', validate({ params: idParams, body: updateRateSchema }), async (req, res) => {
  res.json(await rates.updateRate(req, req.user!.id, parsedParams<typeof idParams>(res).id, req.body));
});

me.delete('/rates/:id', validate({ params: idParams }), async (req, res) => {
  res.json(await rates.deleteRate(req, req.user!.id, parsedParams<typeof idParams>(res).id));
});

me.get('/documents', async (req, res) => {
  res.json({ items: await service.listOwnDocuments(req.user!.id) });
});

me.post('/documents', documentUpload, validate({ body: documentSchema }), async (req, res) => {
  const type = detectFileType(req.file);
  const doc = await service.uploadDocument(req, req.user!.id, req.body, { buffer: req.file!.buffer, ...type });
  res.status(201).json({ document: doc });
});

me.get('/slots', validate({ query: dateRangeQuery }), async (req, res) => {
  const { from, to } = parsedQuery<typeof dateRangeQuery>(res);
  res.json({ items: await service.listOwnSlots(req.user!.id, from, to) });
});

me.post('/slots', validate({ body: createSlotsSchema }), async (req, res) => {
  res.status(201).json(await service.createSlots(req, req.user!.id, req.body));
});

me.post('/slots/open', validate({ body: openSlotsSchema }), async (req, res) => {
  res.status(201).json(await schedule.openSlotsFromPracticeHours(req, req.user!.id, req.body.weeks));
});

me.delete('/slots/:id', validate({ params: idParams }), async (req, res) => {
  await service.removeSlot(req, req.user!.id, parsedParams<typeof idParams>(res).id);
  res.status(204).end();
});

me.post('/slots/:id/reopen', validate({ params: idParams }), async (req, res) => {
  await schedule.reopenSlot(req, req.user!.id, parsedParams<typeof idParams>(res).id);
  res.status(204).end();
});

me.put('/practice-hours', validate({ body: practiceHoursSchema }), async (req, res) => {
  res.json({ practiceHours: await schedule.savePracticeHours(req, req.user!.id, req.body) });
});

me.get('/time-off', async (req, res) => {
  res.json({ items: await schedule.listTimeOff(req.user!.id) });
});

me.post('/time-off', validate({ body: timeOffSchema }), async (req, res) => {
  res.status(201).json(await schedule.addTimeOff(req, req.user!.id, req.body));
});

me.delete('/time-off/:id', validate({ params: idParams }), async (req, res) => {
  await schedule.removeTimeOff(req, req.user!.id, parsedParams<typeof idParams>(res).id);
  res.status(204).end();
});

// ----- Client data: approved account + two-step verification required -----
const clientData = Router();
clientData.use(requireClientDataClearance, (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

clientData.get('/agenda', async (req, res) => {
  res.json(await workspace.getAgenda(req, req.user!.id));
});

clientData.get('/bookings', validate({ query: bookingListQuery }), async (req, res) => {
  res.json(await listForPsychologist(req.user!.id, parsedQuery<typeof bookingListQuery>(res)));
});

clientData.get('/clients', async (req, res) => {
  res.json({ items: await workspace.listClients(req, req.user!.id) });
});

clientData.get('/clients/:clientId', validate({ params: clientParams }), async (req, res) => {
  res.json({ client: await workspace.getClient(req, req.user!.id, parsedParams<typeof clientParams>(res).clientId) });
});

clientData.put('/clients/:clientId/goals', validate({ params: clientParams, body: goalsSchema }), async (req, res) => {
  const { clientId } = parsedParams<typeof clientParams>(res);
  res.json(await workspace.saveGoals(req, req.user!.id, clientId, req.body.goals));
});

clientData.get('/access-log', validate({ query: accessLogQuery }), async (req, res) => {
  res.json(await workspace.listAccessLog(req.user!.id, parsedQuery<typeof accessLogQuery>(res)));
});

me.use(clientData);

psychologistsRouter.use('/me', me);

// ----- Public routes -----
psychologistsRouter.get('/available-now', async (_req, res) => {
  res.json({ items: await listAvailableSoon() });
});

psychologistsRouter.get('/', validate({ query: listPsychologistsQuery }), async (_req, res) => {
  res.json(await service.listPublic(parsedQuery<typeof listPsychologistsQuery>(res)));
});

psychologistsRouter.get('/:id', validate({ params: idParams }), async (_req, res) => {
  res.json({ psychologist: await service.getPublic(parsedParams<typeof idParams>(res).id) });
});

psychologistsRouter.get(
  '/:id/slots',
  validate({ params: idParams, query: dateRangeQuery }),
  async (_req, res) => {
    const { from, to } = parsedQuery<typeof dateRangeQuery>(res);
    res.json({ items: await service.listAvailableSlots(parsedParams<typeof idParams>(res).id, from, to) });
  },
);
