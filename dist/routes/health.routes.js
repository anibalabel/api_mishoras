"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createHealthRouter = createHealthRouter;
const express_1 = require("express");
function createHealthRouter(db) {
    const router = (0, express_1.Router)();
    router.get('/', async (_req, res) => {
        let firestoreStatus = 'ok';
        try {
            await db.collection('users').limit(1).get();
        }
        catch {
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
