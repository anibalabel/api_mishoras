import { Router } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import type { AuthRequest } from '../middlewares/requireAuth';
import { deviceHeartbeatSchema } from '../schemas/device.schema';

export function createDevicesRouter(db: Firestore) {
  const router = Router();

  router.get('/', async (req: AuthRequest, res, next) => {
    try {
      const { uid } = req.user!;
      const snap = await db.collection('users').doc(uid).collection('devices').get();
      const devices = snap.docs
        .map((doc) => doc.data() as Record<string, unknown>)
        .sort((a, b) => {
          const timeA = typeof a.lastSeenAt === 'string' ? Date.parse(a.lastSeenAt) : 0;
          const timeB = typeof b.lastSeenAt === 'string' ? Date.parse(b.lastSeenAt) : 0;
          return timeB - timeA;
        });

      return res.json({ devices });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/heartbeat', async (req: AuthRequest, res, next) => {
    try {
      const { uid } = req.user!;
      const parsed = deviceHeartbeatSchema.parse(req.body);
      const now = new Date().toISOString();

      const record = {
        ...parsed,
        lastSeenAt: now,
      };

      await db
        .collection('users')
        .doc(uid)
        .collection('devices')
        .doc(parsed.deviceId)
        .set(record, { merge: true });

      return res.status(200).json(record);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
