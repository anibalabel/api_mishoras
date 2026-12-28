import { z } from 'zod';

export const HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const shiftsSchema = z.object({
  mananaStart: z.string().regex(HH_MM_REGEX, 'Formato inválido (HH:mm)'),
  mananaEnd: z.string().regex(HH_MM_REGEX, 'Formato inválido (HH:mm)'),
  tardeStart: z.string().regex(HH_MM_REGEX, 'Formato inválido (HH:mm)'),
  tardeEnd: z.string().regex(HH_MM_REGEX, 'Formato inválido (HH:mm)'),
  nocheStart: z.string().regex(HH_MM_REGEX, 'Formato inválido (HH:mm)'),
  nocheEnd: z.string().regex(HH_MM_REGEX, 'Formato inválido (HH:mm)'),
});

export const settingsSchema = z.object({
  rateValue: z.number().finite().min(0).max(1_000_000),
  rateType: z.enum(['hourly', 'daily']),
  defaultOvertimeRateValue: z.number().finite().min(0).max(1_000_000),
  currencySymbol: z.string().trim().min(1).max(8),
  shifts: shiftsSchema,
  updatedAt: z.string().datetime({ offset: true }).optional(),
});

export type UserSettings = z.infer<typeof settingsSchema> & {
  updatedAt: string;
};

export const DEFAULT_SETTINGS: Omit<UserSettings, 'updatedAt'> = {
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
