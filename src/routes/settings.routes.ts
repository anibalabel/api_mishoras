import { Router } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import type { AuthRequest } from '../middlewares/requireAuth';
import { DEFAULT_SETTINGS, settingsSchema } from '../schemas/settings.schema';

export function createSettingsRouter(db: Firestore) {
  const router = Router();

  router.get('/', async (req: AuthRequest, res, next) => {
    try {
      const { uid } = req.user!;
      const doc = await db
        .collection('users')
        .doc(uid)
        .collection('settings')
        .doc('preferences')
        .get();

      if (!doc.exists) {
        return res.json({
          ...DEFAULT_SETTINGS,
          updatedAt: null,
        });
      }

      return res.json(doc.data());
    } catch (err) {
      return next(err);
    }
  });

  router.put('/', async (req: AuthRequest, res, next) => {
    try {
      const { uid } = req.user!;
      const parsed = settingsSchema.parse(req.body);
      const now = new Date().toISOString();

      const settingsData = {
        rateValue: parsed.rateValue,
        rateType: parsed.rateType,
        defaultOvertimeRateValue: parsed.defaultOvertimeRateValue,
        currencySymbol: parsed.currencySymbol,
        shifts: parsed.shifts,
        updatedAt: now,
      };

      const userRef = db.collection('users').doc(uid);
      await userRef.collection('settings').doc('preferences').set(settingsData);
      await userRef.set({ uid, lastSyncAt: now }, { merge: true });

      return res.json(settingsData);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
