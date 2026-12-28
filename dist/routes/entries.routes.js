"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createEntriesRouter = createEntriesRouter;
const express_1 = require("express");
const node_crypto_1 = __importDefault(require("node:crypto"));
const workEntry_schema_1 = require("../schemas/workEntry.schema");
function parseOptionalIsoMs(value) {
    if (typeof value !== 'string' || !value.trim()) {
        return null;
    }
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? null : ms;
}
function createEntriesRouter(db) {
    const router = (0, express_1.Router)();
    router.get('/', async (req, res, next) => {
        try {
            const { uid } = req.user;
            const fromMs = parseOptionalIsoMs(req.query.from);
            const toMs = parseOptionalIsoMs(req.query.to);
            const sinceMs = parseOptionalIsoMs(req.query.since);
            const includeDeleted = req.query.includeDeleted === 'true' || sinceMs !== null;
            if (req.query.from && fromMs === null) {
                return res.status(400).json({ error: 'Parámetro "from" no es una fecha válida' });
            }
            if (req.query.to && toMs === null) {
                return res.status(400).json({ error: 'Parámetro "to" no es una fecha válida' });
            }
            if (req.query.since && sinceMs === null) {
                return res.status(400).json({ error: 'Parámetro "since" no es una fecha válida' });
            }
            const snap = await db.collection('users').doc(uid).collection('work_entries').get();
            const entries = [];
            for (const doc of snap.docs) {
                const data = doc.data();
                if (!includeDeleted && data.deletedAt) {
                    continue;
                }
                const entryDateMs = Date.parse(data.date);
                if (fromMs !== null && !Number.isNaN(entryDateMs) && entryDateMs < fromMs) {
                    continue;
                }
                if (toMs !== null && !Number.isNaN(entryDateMs) && entryDateMs > toMs) {
                    continue;
                }
                if (sinceMs !== null) {
                    const updatedMs = Date.parse(data.updatedAt);
                    if (Number.isNaN(updatedMs) || updatedMs <= sinceMs) {
                        continue;
                    }
                }
                entries.push(data);
            }
            entries.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
            return res.json({ entries });
        }
        catch (err) {
            return next(err);
        }
    });
    router.post('/', async (req, res, next) => {
        try {
            const { uid } = req.user;
            const parsed = workEntry_schema_1.workEntryCreateSchema.parse(req.body);
            const uuid = parsed.uuid ?? node_crypto_1.default.randomUUID();
            const now = new Date().toISOString();
            const entry = (0, workEntry_schema_1.normalizeWorkEntry)(parsed, uuid, now, null);
            const userRef = db.collection('users').doc(uid);
            await userRef.collection('work_entries').doc(uuid).set(entry);
            await userRef.set({ uid, lastSyncAt: now }, { merge: true });
            return res.status(201).json(entry);
        }
        catch (err) {
            return next(err);
        }
    });
    router.put('/:uuid', async (req, res, next) => {
        try {
            const { uid } = req.user;
            const uuid = workEntry_schema_1.uuidParamSchema.parse(req.params.uuid);
            const patch = workEntry_schema_1.workEntryUpdateSchema.parse(req.body);
            const userRef = db.collection('users').doc(uid);
            const entryRef = userRef.collection('work_entries').doc(uuid);
            const existingSnap = await entryRef.get();
            if (!existingSnap.exists) {
                return res.status(404).json({ error: 'Registro no encontrado' });
            }
            const existing = existingSnap.data();
            const now = new Date().toISOString();
            const updated = {
                ...existing,
                ...patch,
                uuid,
                notes: patch.notes !== undefined ? (patch.notes ?? '') : existing.notes,
                startTime: patch.startTime !== undefined ? (patch.startTime ?? null) : existing.startTime,
                endTime: patch.endTime !== undefined ? (patch.endTime ?? null) : existing.endTime,
                overtimeRateValue: patch.overtimeRateValue !== undefined
                    ? (patch.overtimeRateValue ?? null)
                    : existing.overtimeRateValue,
                overtimeStartTime: patch.overtimeStartTime !== undefined
                    ? (patch.overtimeStartTime ?? null)
                    : existing.overtimeStartTime,
                overtimeEndTime: patch.overtimeEndTime !== undefined
                    ? (patch.overtimeEndTime ?? null)
                    : existing.overtimeEndTime,
                overtimeDurationInMinutes: patch.overtimeDurationInMinutes !== undefined
                    ? (patch.overtimeDurationInMinutes ?? null)
                    : existing.overtimeDurationInMinutes,
                updatedAt: now,
                deletedAt: existing.deletedAt ?? null,
            };
            await entryRef.set(updated);
            await userRef.set({ uid, lastSyncAt: now }, { merge: true });
            return res.json(updated);
        }
        catch (err) {
            return next(err);
        }
    });
    router.delete('/:uuid', async (req, res, next) => {
        try {
            const { uid } = req.user;
            const uuid = workEntry_schema_1.uuidParamSchema.parse(req.params.uuid);
            const userRef = db.collection('users').doc(uid);
            const entryRef = userRef.collection('work_entries').doc(uuid);
            const existingSnap = await entryRef.get();
            if (!existingSnap.exists) {
                return res.status(404).json({ error: 'Registro no encontrado' });
            }
            const existing = existingSnap.data();
            const now = new Date().toISOString();
            const deletedEntry = {
                ...existing,
                uuid,
                deletedAt: now,
                updatedAt: now,
            };
            await entryRef.set(deletedEntry);
            await userRef.set({ uid, lastSyncAt: now }, { merge: true });
            return res.json(deletedEntry);
        }
        catch (err) {
            return next(err);
        }
    });
    return router;
}
