"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createDevicesRouter = createDevicesRouter;
const express_1 = require("express");
const device_schema_1 = require("../schemas/device.schema");
function createDevicesRouter(db) {
    const router = (0, express_1.Router)();
    router.get('/', async (req, res, next) => {
        try {
            const { uid } = req.user;
            const snap = await db.collection('users').doc(uid).collection('devices').get();
            const devices = snap.docs
                .map((doc) => doc.data())
                .sort((a, b) => {
                const timeA = typeof a.lastSeenAt === 'string' ? Date.parse(a.lastSeenAt) : 0;
                const timeB = typeof b.lastSeenAt === 'string' ? Date.parse(b.lastSeenAt) : 0;
                return timeB - timeA;
            });
            return res.json({ devices });
        }
        catch (err) {
            return next(err);
        }
    });
    router.post('/heartbeat', async (req, res, next) => {
        try {
            const { uid } = req.user;
            const parsed = device_schema_1.deviceHeartbeatSchema.parse(req.body);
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
        }
        catch (err) {
            return next(err);
        }
    });
    return router;
}
