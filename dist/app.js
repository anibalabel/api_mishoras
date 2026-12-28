"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const express_rate_limit_1 = require("express-rate-limit");
const zod_1 = require("zod");
const requireAuth_1 = require("./middlewares/requireAuth");
const requireAdmin_1 = require("./middlewares/requireAdmin");
const health_routes_1 = require("./routes/health.routes");
const me_routes_1 = require("./routes/me.routes");
const devices_routes_1 = require("./routes/devices.routes");
const settings_routes_1 = require("./routes/settings.routes");
const entries_routes_1 = require("./routes/entries.routes");
const sync_routes_1 = require("./routes/sync.routes");
const admin_routes_1 = require("./routes/admin.routes");
function normalizeBasePath(raw) {
    const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
    if (!trimmed || trimmed === '/') {
        return '';
    }
    return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}
function parseCorsOrigins(rawOrigin) {
    const source = rawOrigin ?? process.env.CORS_ORIGIN ?? 'http://localhost:5173';
    return source
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
}
function createApp({ services, corsOrigin, basePath, disableRateLimit = false, }) {
    const app = (0, express_1.default)();
    const allowedOrigins = parseCorsOrigins(corsOrigin);
    const normalizedBasePath = normalizeBasePath(basePath ?? process.env.BASE_PATH);
    app.set('trust proxy', 1);
    app.use((0, helmet_1.default)());
    app.use((0, cors_1.default)({
        origin(origin, callback) {
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }
            return callback(new Error('Origen no permitido por CORS'));
        },
        credentials: true,
    }));
    app.use(express_1.default.json({ limit: '1mb' }));
    const globalLimiter = (0, express_rate_limit_1.rateLimit)({
        windowMs: 15 * 60 * 1000,
        max: 100,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'Demasiadas peticiones. Inténtalo de nuevo más tarde.' },
    });
    const syncPushLimiter = (0, express_rate_limit_1.rateLimit)({
        windowMs: 15 * 60 * 1000,
        max: 30,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'Límite de sincronización alcanzado. Espera unos minutos.' },
    });
    const apiRouter = express_1.default.Router();
    if (!disableRateLimit) {
        apiRouter.use(globalLimiter);
    }
    const requireAuth = (0, requireAuth_1.createRequireAuth)(services.authAdmin);
    apiRouter.use('/health', (0, health_routes_1.createHealthRouter)(services.db));
    apiRouter.use('/me', requireAuth, (0, me_routes_1.createMeRouter)(services.db, services.authAdmin));
    apiRouter.use('/export', requireAuth, (0, me_routes_1.createExportRouter)(services.db));
    apiRouter.use('/devices', requireAuth, (0, devices_routes_1.createDevicesRouter)(services.db));
    apiRouter.use('/settings', requireAuth, (0, settings_routes_1.createSettingsRouter)(services.db));
    apiRouter.use('/entries', requireAuth, (0, entries_routes_1.createEntriesRouter)(services.db));
    apiRouter.use('/sync', requireAuth, (0, sync_routes_1.createSyncRouter)(services.db, disableRateLimit ? undefined : syncPushLimiter));
    apiRouter.use('/admin', requireAuth, requireAdmin_1.requireAdmin, (0, admin_routes_1.createAdminRouter)(services.db));
    const infoPayload = {
        service: 'MiHoras Cloud API',
        status: 'ok',
        health: `${normalizedBasePath}/api/health`,
    };
    app.get('/', (_req, res) => {
        return res.json(infoPayload);
    });
    if (normalizedBasePath) {
        app.get(normalizedBasePath, (_req, res) => {
            return res.json(infoPayload);
        });
    }
    app.use('/api', apiRouter);
    if (normalizedBasePath) {
        app.use(`${normalizedBasePath}/api`, apiRouter);
    }
    app.use((_req, res) => {
        return res.status(404).json({ error: 'Ruta no encontrada' });
    });
    app.use((err, _req, res, _next) => {
        if (err instanceof zod_1.ZodError) {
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
