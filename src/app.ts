import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { ZodError } from 'zod';
import type { FirebaseServices } from './config/firebaseAdmin';
import { createRequireAuth } from './middlewares/requireAuth';
import { requireAdmin } from './middlewares/requireAdmin';
import { createHealthRouter } from './routes/health.routes';
import { createMeRouter, createExportRouter } from './routes/me.routes';
import { createDevicesRouter } from './routes/devices.routes';
import { createSettingsRouter } from './routes/settings.routes';
import { createEntriesRouter } from './routes/entries.routes';
import { createSyncRouter } from './routes/sync.routes';
import { createAdminRouter } from './routes/admin.routes';

export interface CreateAppOptions {
  services: FirebaseServices;
  corsOrigin?: string;
  disableRateLimit?: boolean;
}

function parseCorsOrigins(rawOrigin?: string): string[] {
  const source = rawOrigin ?? process.env.CORS_ORIGIN ?? 'http://localhost:5173';
  return source
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function createApp({ services, corsOrigin, disableRateLimit = false }: CreateAppOptions) {
  const app = express();
  const allowedOrigins = parseCorsOrigins(corsOrigin);

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origen no permitido por CORS'));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiadas peticiones. Inténtalo de nuevo más tarde.' },
  });

  const syncPushLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Límite de sincronización alcanzado. Espera unos minutos.' },
  });

  if (!disableRateLimit) {
    app.use('/api', globalLimiter);
  }

  const requireAuth = createRequireAuth(services.authAdmin);

  app.use('/api/health', createHealthRouter(services.db));
  app.use('/api/me', requireAuth, createMeRouter(services.db, services.authAdmin));
  app.use('/api/export', requireAuth, createExportRouter(services.db));
  app.use('/api/devices', requireAuth, createDevicesRouter(services.db));
  app.use('/api/settings', requireAuth, createSettingsRouter(services.db));
  app.use('/api/entries', requireAuth, createEntriesRouter(services.db));
  app.use(
    '/api/sync',
    requireAuth,
    createSyncRouter(services.db, disableRateLimit ? undefined : syncPushLimiter)
  );
  app.use('/api/admin', requireAuth, requireAdmin, createAdminRouter(services.db));

  app.use((_req, res) => {
    return res.status(404).json({ error: 'Ruta no encontrada' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      return res.status(400).json({
        error: 'Datos de entrada inválidos',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

    if (err instanceof Error && err.message === 'Origen no permitido por CORS') {
      return res.status(403).json({ error: err.message });
    }

    console.error('[API Error]', err);
    return res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}
