"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSyncRouter = createSyncRouter;
const express_1 = require("express");
const settings_schema_1 = require("../schemas/settings.schema");
const workEntry_schema_1 = require("../schemas/workEntry.schema");
function parseIsoMs(value) {
    if (typeof value !== 'string') {
        return 0;
    }
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? 0 : ms;
}
function createSyncRouter(db, pushRateLimiter) {
    const router = (0, express_1.Router)();
    const pushHandlers = [];
    if (pushRateLimiter) {
        pushHandlers.push(pushRateLimiter);
    }
    router.post('/push', ...pushHandlers, async (req, res, next) => {
        try {
            const { uid } = req.user;
            const payload = workEntry_schema_1.syncPushSchema.parse(req.body);
            const serverTime = new Date().toISOString();
            const userRef = db.collection('users').doc(uid);
            const appliedEntries = [];
            const skippedEntries = [];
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
                const existingMap = new Map();
                for (const doc of existingSnap.docs) {
                    existingMap.set(doc.id, doc.data());
                }
                const toWrite = [];
                for (const incoming of payload.entries) {
                    const existing = existingMap.get(incoming.uuid);
                    const incomingMs = parseIsoMs(incoming.updatedAt);
                    const existingMs = existing ? parseIsoMs(existing.updatedAt) : -1;
                    if (!existing || incomingMs >= existingMs) {
                        const normalized = (0, workEntry_schema_1.normalizeWorkEntry)(incoming, incoming.uuid, incoming.updatedAt, incoming.deletedAt ?? null);
                        toWrite.push(normalized);
                        appliedEntries.push(incoming.uuid);
                    }
                    else {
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
        }
        catch (err) {
            return next(err);
        }
    });
    router.get('/pull', async (req, res, next) => {
        try {
            const { uid } = req.user;
            const sinceParam = typeof req.query.since === 'string' ? req.query.since.trim() : '';
            let sinceMs = null;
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
                : { ...settings_schema_1.DEFAULT_SETTINGS, updatedAt: null };
            const entries = [];
            for (const doc of entriesSnap.docs) {
                const entry = doc.data();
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
        }
        catch (err) {
            return next(err);
        }
    });
    return router;
}
