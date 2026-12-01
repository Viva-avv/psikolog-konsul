import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { parsedParams, parsedQuery, validate } from '../../middleware/validate';
import { openFile } from '../../lib/storage';
import {
  documentReviewSchema,
  feeSettingsSchema,
  idParams,
  identityCheckSchema,
  rejectSchema,
  serviceParams,
  serviceReviewSchema,
  verificationListQuery,
} from '../psychologists/psychologists.schema';
import * as verification from '../psychologists/verification.service';
import { getFeeSettings, updateFeeSettings } from '../pricing/pricing.service';
import { getPlusSettings, listPlusRefunds, markPlusRefunded, updatePlusPrice } from '../plus/plus.service';
import {
  auditListQuery,
  incidentListQuery,
  incidentUpdateSchema,
  listUsersQuery,
  pageQuery,
  plusPriceSchema,
  userStatusSchema,
} from './admin.schema';
import * as admin from './admin.service';

const id = (res: Parameters<typeof parsedParams>[0]) => parsedParams<typeof idParams>(res).id;

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole('ADMIN'));

adminRouter.get('/reports/summary', async (_req, res) => {
  res.json(await admin.summaryReport());
});

adminRouter.get('/platform-fee', async (_req, res) => {
  res.json({ fee: await getFeeSettings() });
});

adminRouter.put('/platform-fee', validate({ body: feeSettingsSchema }), async (req, res) => {
  res.json({ fee: await updateFeeSettings(req, req.body) });
});

adminRouter.get('/plus', async (_req, res) => {
  res.json({ plus: await getPlusSettings() });
});

adminRouter.put('/plus', validate({ body: plusPriceSchema }), async (req, res) => {
  res.json({ plus: await updatePlusPrice(req, req.body.price) });
});

adminRouter.get('/users', validate({ query: listUsersQuery }), async (_req, res) => {
  res.json(await admin.listUsers(parsedQuery<typeof listUsersQuery>(res)));
});

adminRouter.patch('/users/:id/status', validate({ params: idParams, body: userStatusSchema }), async (req, res) => {
  await admin.setUserStatus(req, id(res), req.body.status);
  res.status(204).end();
});

adminRouter.get('/crisis-incidents', validate({ query: incidentListQuery }), async (_req, res) => {
  res.json(await admin.listIncidents(parsedQuery<typeof incidentListQuery>(res)));
});

adminRouter.post('/crisis-incidents/:id/reveal-contact', validate({ params: idParams }), async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ contact: await admin.revealIncidentContact(req, id(res)) });
});

adminRouter.patch(
  '/crisis-incidents/:id',
  validate({ params: idParams, body: incidentUpdateSchema }),
  async (req, res) => {
    await admin.updateIncident(req, id(res), req.body.status);
    res.status(204).end();
  },
);

adminRouter.get('/refunds', validate({ query: pageQuery }), async (_req, res) => {
  res.json(await admin.listRefunds(parsedQuery<typeof pageQuery>(res)));
});

adminRouter.post('/payments/:id/mark-refunded', validate({ params: idParams }), async (req, res) => {
  await admin.markRefunded(req, id(res));
  res.status(204).end();
});

adminRouter.get('/plus-refunds', async (_req, res) => {
  res.json({ items: await listPlusRefunds() });
});

adminRouter.post('/plus-purchases/:id/mark-refunded', validate({ params: idParams }), async (req, res) => {
  await markPlusRefunded(req, id(res));
  res.status(204).end();
});

adminRouter.get('/audit-logs', validate({ query: auditListQuery }), async (_req, res) => {
  res.json(await admin.listAuditLogs(parsedQuery<typeof auditListQuery>(res)));
});

adminRouter.get('/deletion-requests', validate({ query: pageQuery }), async (_req, res) => {
  res.json(await admin.listDeletionRequests(parsedQuery<typeof pageQuery>(res)));
});

adminRouter.get('/psychologists', validate({ query: verificationListQuery }), async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(await verification.listForVerification(parsedQuery<typeof verificationListQuery>(res)));
});

adminRouter.get('/documents/:id/file', validate({ params: idParams }), async (req, res) => {
  const doc = await verification.getDocumentForAdmin(req, parsedParams<typeof idParams>(res).id);
  const stream = await openFile(doc.fileKey);
  res.setHeader('Content-Type', doc.mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${doc.type}-${doc.id}"`);
  res.setHeader('Cache-Control', 'no-store');
  stream.pipe(res);
});

adminRouter.post('/documents/:id/review', validate({ params: idParams, body: documentReviewSchema }), async (req, res) => {
  await verification.reviewDocument(req, parsedParams<typeof idParams>(res).id, req.body);
  res.status(204).end();
});

adminRouter.post(
  '/psychologists/:id/identity',
  validate({ params: idParams, body: identityCheckSchema }),
  async (req, res) => {
    await verification.recordIdentityCheck(req, parsedParams<typeof idParams>(res).id, req.body);
    res.status(204).end();
  },
);

adminRouter.post(
  '/psychologists/:id/services/:type/review',
  validate({ params: serviceParams, body: serviceReviewSchema }),
  async (req, res) => {
    const { id: profileId, type } = parsedParams<typeof serviceParams>(res);
    await verification.reviewService(req, profileId, type, req.body);
    res.status(204).end();
  },
);

adminRouter.post('/psychologists/:id/reject', validate({ params: idParams, body: rejectSchema }), async (req, res) => {
  await verification.rejectApplication(req, parsedParams<typeof idParams>(res).id, req.body.note);
  res.status(204).end();
});

