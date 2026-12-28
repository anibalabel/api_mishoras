import { Router } from 'express';
import type { Firestore } from 'firebase-admin/firestore';

export function createHealthRouter(db: Firestore) {
  const router = Router();

  router.get('/', async (_req, res) => {
    let firestoreStatus: 'ok' | 'error' = 'ok';
    try {
      await db.collection('users').limit(1).get();
    } catch {
      firestoreStatus = 'error';
    }

    const status = firestoreStatus === 'ok' ? 'ok' : 'degraded';
    return res.status(firestoreStatus === 'ok' ? 200 : 503).json({
      status,
      firestore: firestoreStatus,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  return router;
}
