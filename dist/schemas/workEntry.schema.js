"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.syncPushSchema = exports.syncWorkEntrySchema = exports.workEntryUpdateSchema = exports.workEntryCreateSchema = exports.uuidParamSchema = exports.workEntryBaseSchema = void 0;
exports.normalizeWorkEntry = normalizeWorkEntry;
const zod_1 = require("zod");
const settings_schema_1 = require("./settings.schema");
const device_schema_1 = require("./device.schema");
const optionalTimeString = zod_1.z
    .string()
    .regex(settings_schema_1.HH_MM_REGEX, 'Formato de hora inválido (HH:mm)')
    .nullable()
    .optional();
const isoDateString = zod_1.z.string().datetime({ offset: true });
exports.workEntryBaseSchema = zod_1.z.object({
    date: isoDateString,
    durationInMinutes: zod_1.z.number().int().min(0).max(1440 * 7),
    appliedRateValue: zod_1.z.number().finite().min(0).max(1_000_000),
    appliedRateType: zod_1.z.enum(['hourly', 'daily']),
    notes: zod_1.z.string().max(2000).nullable().optional().default(''),
    startTime: optionalTimeString,
    endTime: optionalTimeString,
    isOvertime: zod_1.z.boolean().optional().default(false),
    overtimeRateValue: zod_1.z.number().finite().min(0).max(1_000_000).nullable().optional(),
    hasOvertimeBlock: zod_1.z.boolean().optional().default(false),
    overtimeStartTime: optionalTimeString,
    overtimeEndTime: optionalTimeString,
    overtimeDurationInMinutes: zod_1.z.number().int().min(0).max(1440).nullable().optional(),
});
exports.uuidParamSchema = zod_1.z
    .string()
    .trim()
    .min(1)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Identificador UUID inválido');
exports.workEntryCreateSchema = exports.workEntryBaseSchema.extend({
    uuid: exports.uuidParamSchema.optional(),
});
exports.workEntryUpdateSchema = exports.workEntryBaseSchema.partial();
exports.syncWorkEntrySchema = exports.workEntryBaseSchema.extend({
    uuid: exports.uuidParamSchema,
    updatedAt: isoDateString,
    deletedAt: isoDateString.nullable().optional().default(null),
});
exports.syncPushSchema = zod_1.z.object({
    entries: zod_1.z.array(exports.syncWorkEntrySchema).max(500).optional().default([]),
    settings: settings_schema_1.settingsSchema.optional(),
    device: device_schema_1.deviceHeartbeatSchema.optional(),
});
function normalizeWorkEntry(input, uuid, updatedAt, deletedAt = null) {
    return {
        uuid,
        date: input.date,
        durationInMinutes: input.durationInMinutes,
        appliedRateValue: input.appliedRateValue,
        appliedRateType: input.appliedRateType,
        notes: input.notes ?? '',
        startTime: input.startTime ?? null,
        endTime: input.endTime ?? null,
        isOvertime: input.isOvertime ?? false,
        overtimeRateValue: input.overtimeRateValue ?? null,
        hasOvertimeBlock: input.hasOvertimeBlock ?? false,
        overtimeStartTime: input.overtimeStartTime ?? null,
        overtimeEndTime: input.overtimeEndTime ?? null,
        overtimeDurationInMinutes: input.overtimeDurationInMinutes ?? null,
        updatedAt,
        deletedAt,
    };
}
