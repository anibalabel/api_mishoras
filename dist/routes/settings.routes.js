"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSettingsRouter = createSettingsRouter;
const express_1 = require("express");
const settings_schema_1 = require("../schemas/settings.schema");
function createSettingsRouter(db) {
    const router = (0, express_1.Router)();
    router.get('/', async (req, res, next) => {
        try {
            const { uid } = req.user;
            const doc = await db
                .collection('users')
                .doc(uid)
                .collection('settings')
                .doc('preferences')
                .get();
            if (!doc.exists) {
                return res.json({
                    ...settings_schema_1.DEFAULT_SETTINGS,
                    updatedAt: null,
                });
            }
            return res.json(doc.data());
        }
        catch (err) {
            return next(err);
        }
    });
    router.put('/', async (req, res, next) => {
        try {
            const { uid } = req.user;
            const parsed = settings_schema_1.settingsSchema.parse(req.body);
            const now = new Date().toISOString();
            const settingsData = {
                rateValue: parsed.rateValue,
                rateType: parsed.rateType,
                defaultOvertimeRateValue: parsed.defaultOvertimeRateValue,
                currencySymbol: parsed.currencySymbol,
                shifts: parsed.shifts,
                updatedAt: now,
            };
            const userRef = db.collection('users').doc(uid);
            await userRef.collection('settings').doc('preferences').set(settingsData);
            await userRef.set({ uid, lastSyncAt: now }, { merge: true });
            return res.json(settingsData);
        }
        catch (err) {
            return next(err);
        }
    });
    return router;
}
