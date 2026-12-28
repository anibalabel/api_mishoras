"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAdminRouter = createAdminRouter;
const express_1 = require("express");
function createAdminRouter(db) {
    const router = (0, express_1.Router)();
    router.get('/stats', async (_req, res, next) => {
        try {
            const usersSnap = await db.collection('users').get();
            const todayPrefix = new Date().toISOString().slice(0, 10);
            let syncedTodayCount = 0;
            let totalEntries = 0;
            let activeEntries = 0;
            for (const userDoc of usersSnap.docs) {
                const userData = userDoc.data() ?? {};
                if (typeof userData.lastSyncAt === 'string' && userData.lastSyncAt.startsWith(todayPrefix)) {
                    syncedTodayCount += 1;
                }
                const entriesSnap = await userDoc.ref.collection('work_entries').get();
                totalEntries += entriesSnap.docs.length;
                for (const entryDoc of entriesSnap.docs) {
                    const entryData = entryDoc.data() ?? {};
                    if (!entryData.deletedAt) {
                        activeEntries += 1;
                    }
                }
            }
            return res.json({
                totalUsers: usersSnap.docs.length,
                syncedTodayCount,
                totalEntries,
                activeEntries,
                uptimeSeconds: Math.floor(process.uptime()),
                serverTime: new Date().toISOString(),
            });
        }
        catch (err) {
            return next(err);
        }
    });
    router.get('/users', async (req, res, next) => {
        try {
            const rawPage = Number.parseInt(String(req.query.page ?? '1'), 10);
            const rawLimit = Number.parseInt(String(req.query.limit ?? '20'), 10);
            const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
            const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 100) : 20;
            const usersSnap = await db.collection('users').get();
            const allUsers = usersSnap.docs
                .map((doc) => ({ ref: doc.ref, data: doc.data() ?? {}, id: doc.id }))
                .sort((a, b) => {
                const ta = typeof a.data.createdAt === 'string' ? Date.parse(a.data.createdAt) : 0;
                const tb = typeof b.data.createdAt === 'string' ? Date.parse(b.data.createdAt) : 0;
                return tb - ta;
            });
            const total = allUsers.length;
            const totalPages = Math.max(1, Math.ceil(total / limit));
            const start = (page - 1) * limit;
            const pageDocs = allUsers.slice(start, start + limit);
            const users = await Promise.all(pageDocs.map(async ({ ref, data, id }) => {
                const entriesSnap = await ref.collection('work_entries').get();
                const activeCount = entriesSnap.docs.filter((d) => !d.data()?.deletedAt).length;
                return {
                    uid: data.uid || id,
                    email: data.email || '',
                    displayName: data.displayName || '',
                    role: data.role || 'user',
                    createdAt: data.createdAt ?? null,
                    lastSyncAt: data.lastSyncAt ?? null,
                    entriesCount: activeCount,
                };
            }));
            return res.json({
                users,
                pagination: {
                    page,
                    limit,
                    total,
                    totalPages,
                },
            });
        }
        catch (err) {
            return next(err);
        }
    });
    return router;
}
