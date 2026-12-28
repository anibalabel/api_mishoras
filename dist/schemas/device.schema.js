"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deviceHeartbeatSchema = void 0;
const zod_1 = require("zod");
exports.deviceHeartbeatSchema = zod_1.z.object({
    deviceId: zod_1.z
        .string()
        .trim()
        .min(1)
        .max(128)
        .regex(/^[a-zA-Z0-9._-]+$/, 'deviceId solo puede contener letras, números, punto, guión y guión bajo'),
    deviceName: zod_1.z.string().trim().min(1).max(120),
    platform: zod_1.z.enum(['android', 'ios', 'web', 'desktop', 'other']),
    appVersion: zod_1.z.string().trim().min(1).max(40),
});
