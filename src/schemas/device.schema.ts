import { z } from 'zod';

export const deviceHeartbeatSchema = z.object({
  deviceId: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .regex(/^[a-zA-Z0-9._-]+$/, 'deviceId solo puede contener letras, números, punto, guión y guión bajo'),
  deviceName: z.string().trim().min(1).max(120),
  platform: z.enum(['android', 'ios', 'web', 'desktop', 'other']),
  appVersion: z.string().trim().min(1).max(40),
});

export type DeviceHeartbeatInput = z.infer<typeof deviceHeartbeatSchema>;
export type DeviceRecord = DeviceHeartbeatInput & {
  lastSeenAt: string;
};
