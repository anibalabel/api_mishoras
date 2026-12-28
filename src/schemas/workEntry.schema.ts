import { z } from 'zod';
import { HH_MM_REGEX, settingsSchema } from './settings.schema';
import { deviceHeartbeatSchema } from './device.schema';

const optionalTimeString = z
  .string()
  .regex(HH_MM_REGEX, 'Formato de hora inválido (HH:mm)')
  .nullable()
  .optional();

const isoDateString = z.string().datetime({ offset: true });

export const workEntryBaseSchema = z.object({
  date: isoDateString,
  durationInMinutes: z.number().int().min(0).max(1440 * 7),
  appliedRateValue: z.number().finite().min(0).max(1_000_000),
  appliedRateType: z.enum(['hourly', 'daily']),
  notes: z.string().max(2000).nullable().optional().default(''),
  startTime: optionalTimeString,
  endTime: optionalTimeString,
  isOvertime: z.boolean().optional().default(false),
  overtimeRateValue: z.number().finite().min(0).max(1_000_000).nullable().optional(),
  hasOvertimeBlock: z.boolean().optional().default(false),
  overtimeStartTime: optionalTimeString,
  overtimeEndTime: optionalTimeString,
  overtimeDurationInMinutes: z.number().int().min(0).max(1440).nullable().optional(),
});

export const uuidParamSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Identificador UUID inválido');

export const workEntryCreateSchema = workEntryBaseSchema.extend({
  uuid: uuidParamSchema.optional(),
});

export const workEntryUpdateSchema = workEntryBaseSchema.partial();

export const syncWorkEntrySchema = workEntryBaseSchema.extend({
  uuid: uuidParamSchema,
  updatedAt: isoDateString,
  deletedAt: isoDateString.nullable().optional().default(null),
});

export const syncPushSchema = z.object({
  entries: z.array(syncWorkEntrySchema).max(500).optional().default([]),
  settings: settingsSchema.optional(),
  device: deviceHeartbeatSchema.optional(),
});

export type WorkEntryRecord = {
  uuid: string;
  date: string;
  durationInMinutes: number;
  appliedRateValue: number;
  appliedRateType: 'hourly' | 'daily';
  notes: string;
  startTime: string | null;
  endTime: string | null;
  isOvertime: boolean;
  overtimeRateValue: number | null;
  hasOvertimeBlock: boolean;
  overtimeStartTime: string | null;
  overtimeEndTime: string | null;
  overtimeDurationInMinutes: number | null;
  updatedAt: string;
  deletedAt: string | null;
};

export function normalizeWorkEntry(
  input: z.infer<typeof workEntryBaseSchema>,
  uuid: string,
  updatedAt: string,
  deletedAt: string | null = null
): WorkEntryRecord {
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
