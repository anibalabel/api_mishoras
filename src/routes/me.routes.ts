import { Router } from 'express';
import type { Firestore, DocumentReference } from 'firebase-admin/firestore';
import type { AuthService } from '../config/firebaseAdmin';
import type { AuthRequest } from '../middlewares/requireAuth';
import { DEFAULT_SETTINGS } from '../schemas/settings.schema';

async function deleteSubcollectionInBatches(
  db: Firestore,
  userRef: DocumentReference,
  collectionName: string
): Promise<void> {
  const snapshot = await userRef.collection(collectionName).get();
  if (snapshot.empty) {
    return;
  }

  const chunkSize = 400;
  for (let i = 0; i < snapshot.docs.length; i += chunkSize) {
    const batch = db.batch();
    for (const doc of snapshot.docs.slice(i, i + chunkSize)) {
      batch.delete(doc.ref);
    }
    await batch.commit();
  }
}

export function createMeRouter(db: Firestore, authAdmin: AuthService) {
  const router = Router();

  router.get('/', async (req: AuthRequest, res, next) => {
    try {
      const { uid, email, name, isAdmin } = req.user!;
      const userRef = db.collection('users').doc(uid);
      const snap = await userRef.get();
      const now = new Date().toISOString();

      let profile: Record<string, unknown>;
      if (!snap.exists) {
        profile = {
          uid,
          email: email ?? '',
          displayName: name ?? (email ? email.split('@')[0] : 'Usuario'),
          role: isAdmin ? 'admin' : 'user',
          createdAt: now,
          lastSyncAt: null,
        };
        await userRef.set(profile);
      } else {
        const existing = snap.data() ?? {};
        profile = {
          uid,
          email: (existing.email as string) || email || '',
          displayName: (existing.displayName as string) || name || (email ? email.split('@')[0] : 'Usuario'),
          role: isAdmin ? 'admin' : ((existing.role as string) || 'user'),
          createdAt: (existing.createdAt as string) || now,
          lastSyncAt: (existing.lastSyncAt as string | null) ?? null,
        };

        const patch: Record<string, unknown> = {};
        if (email && existing.email !== email) patch.email = email;
        if (isAdmin && existing.role !== 'admin') patch.role = 'admin';
        if (Object.keys(patch).length > 0) {
          await userRef.set(patch, { merge: true });
        }
      }

      return res.json({ ...profile, isAdmin });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/', async (req: AuthRequest, res, next) => {
    try {
      const { uid } = req.user!;
      const userRef = db.collection('users').doc(uid);

      await deleteSubcollectionInBatches(db, userRef, 'work_entries');
      await deleteSubcollectionInBatches(db, userRef, 'settings');
      await deleteSubcollectionInBatches(db, userRef, 'devices');
      await userRef.delete();
      await authAdmin.deleteUser(uid);

      return res.json({ deleted: true, uid });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export function createExportRouter(db: Firestore) {
  const router = Router();

  router.get('/json', async (req: AuthRequest, res, next) => {
    try {
      const { uid } = req.user!;
      const userRef = db.collection('users').doc(uid);

      const [profileSnap, settingsSnap, entriesSnap, devicesSnap] = await Promise.all([
        userRef.get(),
        userRef.collection('settings').doc('preferences').get(),
        userRef.collection('work_entries').get(),
        userRef.collection('devices').get(),
      ]);

      const exportedAt = new Date().toISOString();
      const datePart = exportedAt.slice(0, 10);

      const payload = {
        exportedAt,
        profile: profileSnap.exists ? profileSnap.data() : { uid, email: req.user?.email ?? '' },
        settings: settingsSnap.exists
          ? settingsSnap.data()
          : { ...DEFAULT_SETTINGS, updatedAt: null },
        entries: entriesSnap.docs.map((doc) => doc.data()),
        devices: devicesSnap.docs.map((doc) => doc.data()),
      };

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="mihoras-backup-${datePart}.json"`);
      return res.status(200).send(JSON.stringify(payload, null, 2));
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
