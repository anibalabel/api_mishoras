"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createMeRouter = createMeRouter;
exports.createExportRouter = createExportRouter;
const express_1 = require("express");
const settings_schema_1 = require("../schemas/settings.schema");
async function deleteSubcollectionInBatches(db, userRef, collectionName) {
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
function createMeRouter(db, authAdmin) {
    const router = (0, express_1.Router)();
    router.get('/', async (req, res, next) => {
        try {
            const { uid, email, name, isAdmin } = req.user;
            const userRef = db.collection('users').doc(uid);
            const snap = await userRef.get();
            const now = new Date().toISOString();
            let profile;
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
            }
            else {
                const existing = snap.data() ?? {};
                profile = {
                    uid,
                    email: existing.email || email || '',
                    displayName: existing.displayName || name || (email ? email.split('@')[0] : 'Usuario'),
                    role: isAdmin ? 'admin' : (existing.role || 'user'),
                    createdAt: existing.createdAt || now,
                    lastSyncAt: existing.lastSyncAt ?? null,
                };
                const patch = {};
                if (email && existing.email !== email)
                    patch.email = email;
                if (isAdmin && existing.role !== 'admin')
                    patch.role = 'admin';
                if (Object.keys(patch).length > 0) {
                    await userRef.set(patch, { merge: true });
                }
            }
            return res.json({ ...profile, isAdmin });
        }
        catch (err) {
            return next(err);
        }
    });
    router.delete('/', async (req, res, next) => {
        try {
            const { uid } = req.user;
            const userRef = db.collection('users').doc(uid);
            await deleteSubcollectionInBatches(db, userRef, 'work_entries');
            await deleteSubcollectionInBatches(db, userRef, 'settings');
            await deleteSubcollectionInBatches(db, userRef, 'devices');
            await userRef.delete();
            await authAdmin.deleteUser(uid);
            return res.json({ deleted: true, uid });
        }
        catch (err) {
            return next(err);
        }
    });
    return router;
}
function createExportRouter(db) {
    const router = (0, express_1.Router)();
    router.get('/json', async (req, res, next) => {
        try {
            const { uid } = req.user;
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
                    : { ...settings_schema_1.DEFAULT_SETTINGS, updatedAt: null },
                entries: entriesSnap.docs.map((doc) => doc.data()),
                devices: devicesSnap.docs.map((doc) => doc.data()),
            };
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="mihoras-backup-${datePart}.json"`);
            return res.status(200).send(JSON.stringify(payload, null, 2));
        }
        catch (err) {
            return next(err);
        }
    });
    return router;
}
