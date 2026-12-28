"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_SETTINGS = exports.settingsSchema = exports.shiftsSchema = exports.HH_MM_REGEX = void 0;
const zod_1 = require("zod");
exports.HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
exports.shiftsSchema = zod_1.z.object({
    mananaStart: zod_1.z.string().regex(exports.HH_MM_REGEX, 'Formato inválido (HH:mm)'),
    mananaEnd: zod_1.z.string().regex(exports.HH_MM_REGEX, 'Formato inválido (HH:mm)'),
    tardeStart: zod_1.z.string().regex(exports.HH_MM_REGEX, 'Formato inválido (HH:mm)'),
    tardeEnd: zod_1.z.string().regex(exports.HH_MM_REGEX, 'Formato inválido (HH:mm)'),
    nocheStart: zod_1.z.string().regex(exports.HH_MM_REGEX, 'Formato inválido (HH:mm)'),
    nocheEnd: zod_1.z.string().regex(exports.HH_MM_REGEX, 'Formato inválido (HH:mm)'),
});
exports.settingsSchema = zod_1.z.object({
    rateValue: zod_1.z.number().finite().min(0).max(1_000_000),
    rateType: zod_1.z.enum(['hourly', 'daily']),
    defaultOvertimeRateValue: zod_1.z.number().finite().min(0).max(1_000_000),
    currencySymbol: zod_1.z.string().trim().min(1).max(8),
    shifts: exports.shiftsSchema,
    updatedAt: zod_1.z.string().datetime({ offset: true }).optional(),
});
exports.DEFAULT_SETTINGS = {
    rateValue: 10.0,
    rateType: 'hourly',
    defaultOvertimeRateValue: 15.0,
    currencySymbol: '$',
    shifts: {
        mananaStart: '07:00',
        mananaEnd: '15:00',
        tardeStart: '15:00',
        tardeEnd: '23:00',
        nocheStart: '23:00',
        nocheEnd: '07:00',
    },
};
