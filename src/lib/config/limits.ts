// Shared by form controls, request validation and the practice facilitator.
export const MAX_PARTICIPANTS = 8;
export const MAX_PDF_MB = 5;
export const MAX_PDF_BYTES = MAX_PDF_MB * 1024 * 1024;
export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE = new RegExp(`^[A-Z0-9]{${ROOM_CODE_LENGTH}}$`);

export const textLimits = {
  displayName: 40,
  university: 120,
  topic: 180,
  notes: 50_000,
  material: 100_000,
  answer: 6_000,
  takeaway: 600,
  message: 4_000,
} as const;

// Realtime notifications supplement polling. Keep the online window longer than both.
export const roomTiming = {
  localPollMs: 1_000,
  cloudPollMs: 5_000,
  onlineWindowMs: 20_000,
  nudgeIntervalMs: 30_000,
  nudgeCooldownMs: 29_000,
  signalWindowMs: 30_000,
  voiceContextMs: 120_000,
  memoryRetryMs: 120_000,
} as const;
