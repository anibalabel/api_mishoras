import { Router, type RequestHandler } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import type { AuthRequest } from '../middlewares/requireAuth';
import { DEFAULT_SETTINGS } from '../schemas/settings.schema';
import {
  normalizeWorkEntry,
  syncPushSchema,
  type WorkEntryRecord,
} from '../schemas/workEntry.schema';

function parseIsoMs(value: unknown): number {
  if (typeof value !== 'string') {
    return 0;
  }
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? 0 : ms;
}

export function createSyncRouter(db: Firestore, pushRateLimiter?: RequestHandler) {
  const router = Router();
  const pushHandlers: RequestHandler[] = [];
  if (pushRateLimiter) {
    pushHandlers.push(pushRateLimiter);
  }

  router.post('/push', ...pushHandlers, async (req: AuthRequest, res, next) => {
    try {
      const { uid } = req.user!;
      const payload = syncPushSchema.parse(req.body);
      const serverTime = new Date().toISOString();
      const userRef = db.collection('users').doc(uid);

      const appliedEntries: string[] = [];
      const skippedEntries: string[] = [];
      let settingsUpdated = false;

      if (payload.settings) {
        const settingsRef = userRef.collection('settings').doc('preferences');
        const existingSnap = await settingsRef.get();
        const incomingUpdatedAt = payload.settings.updatedAt ?? serverTime;
        const existingUpdatedAt = existingSnap.exists ? existingSnap.data()?.updatedAt : undefined;

        if (!existingSnap.exists || parseIsoMs(incomingUpdatedAt) >= parseIsoMs(existingUpdatedAt)) {
          await settingsRef.set({
            rateValue: payload.settings.rateValue,
            rateType: payload.settings.rateType,
            defaultOvertimeRateValue: payload.settings.defaultOvertimeRateValue,
            currencySymbol: payload.settings.currencySymbol,
            shifts: payload.settings.shifts,
            updatedAt: incomingUpdatedAt,
          });
          settingsUpdated = true;
        }
      }

      if (payload.entries.length > 0) {
        const entriesCol = userRef.collection('work_entries');
        const existingSnap = await entriesCol.get();
        const existingMap = new Map<string, WorkEntryRecord>();
        for (const doc of existingSnap.docs) {
          existingMap.set(doc.id, doc.data() as WorkEntryRecord);
        }

        const toWrite: WorkEntryRecord[] = [];
        for (const incoming of payload.entries) {
          const existing = existingMap.get(incoming.uuid);
          const incomingMs = parseIsoMs(incoming.updatedAt);
          const existingMs = existing ? parseIsoMs(existing.updatedAt) : -1;

          if (!existing || incomingMs >= existingMs) {
            const normalized = normalizeWorkEntry(
              incoming,
              incoming.uuid,
              incoming.updatedAt,
              incoming.deletedAt ?? null
            );
            toWrite.push(normalized);
            appliedEntries.push(incoming.uuid);
          } else {
            skippedEntries.push(incoming.uuid);
          }
        }

        const chunkSize = 400;
        for (let i = 0; i < toWrite.length; i += chunkSize) {
          const batch = db.batch();
          for (const entry of toWrite.slice(i, i + chunkSize)) {
            batch.set(entriesCol.doc(entry.uuid), entry);
          }
          await batch.commit();
        }
      }

      if (payload.device) {
        await userRef
          .collection('devices')
          .doc(payload.device.deviceId)
          .set({ ...payload.device, lastSeenAt: serverTime }, { merge: true });
      }

      await userRef.set({ uid, lastSyncAt: serverTime }, { merge: true });

      return res.json({
        serverTime,
        appliedEntries,
        skippedEntries,
        settingsUpdated,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/pull', async (req: AuthRequest, res, next) => {
    try {
      const { uid } = req.user!;
      const sinceParam = typeof req.query.since === 'string' ? req.query.since.trim() : '';
      let sinceMs: number | null = null;

      if (sinceParam) {
        const parsed = Date.parse(sinceParam);
        if (Number.isNaN(parsed)) {
          return res.status(400).json({ error: 'Parámetro "since" no es una fecha ISO válida' });
        }
        sinceMs = parsed;
      }

      const userRef = db.collection('users').doc(uid);
      const [settingsSnap, entriesSnap] = await Promise.all([
        userRef.collection('settings').doc('preferences').get(),
        userRef.collection('work_entries').get(),
      ]);

      const settings = settingsSnap.exists
        ? settingsSnap.data()
        : { ...DEFAULT_SETTINGS, updatedAt: null };

      const entries: WorkEntryRecord[] = [];
      for (const doc of entriesSnap.docs) {
        const entry = doc.data() as WorkEntryRecord;
        if (sinceMs !== null) {
          if (parseIsoMs(entry.updatedAt) <= sinceMs) {
            continue;
          }
        }
        entries.push(entry);
      }

      entries.sort((a, b) => parseIsoMs(a.updatedAt) - parseIsoMs(b.updatedAt));

      return res.json({
        serverTime: new Date().toISOString(),
        settings,
        entries,
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
