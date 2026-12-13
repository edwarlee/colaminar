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
  utterance: 1_200,
} as const;

// On-device transcription, overlap handling and discussion summaries.
export const speechTiming = {
  // A finished line can span at most this long. Longer reports are rejected.
  maxUtteranceMs: 60_000,
  // Bounds one speaking interval when a client never reports the end of speech.
  maxSpeakingMs: 120_000,
  // Lines from different microphones that overlap this closely and read alike are crosstalk.
  echoWindowMs: 15_000,
  echoToleranceMs: 1_500,
  echoSimilarity: 0.6,
  // Summaries run when a concept changes, the session ends or enough discussion collects.
  summaryEveryMs: 300_000,
  summaryCooldownMs: 60_000,
  summaryMinWords: 40,
  summaryMaxWords: 1_500,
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
