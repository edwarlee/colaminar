// Shared by form controls, request validation and the practice facilitator.
export const MAX_AGENDA_ITEMS = 12;
export const DEFAULT_PROBLEMS = 3;
export const MAX_PARTICIPANTS = 8;
export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE = new RegExp(`^[A-Z0-9]{${ROOM_CODE_LENGTH}}$`);

// Scripts and worksheets are read in the browser. Only text and a few page images reach the server.
export const materialLimits = {
  files: 6,
  fileMb: 40,
  // Pages of a PDF, sections of a Word file or single images, across all files.
  pages: 600,
  // Per-page excerpts the topic check sees, in characters across all pages.
  outlineChars: 60_000,
  pageOutline: 1_200,
  pageChars: 12_000,
  // Pages sent to the OCR model per room. Images are re-encoded to stay below the size cap.
  ocrPages: 8,
  ocrImageBytes: 2 * 1024 * 1024,
  // Vercel rejects request bodies over 4.5 MB, so the browser sends images in batches.
  ocrRequestBytes: 3.5 * 1024 * 1024,
  ocrPixels: 1_800,
  // Pages with less text than this, or with glyphs that have no text, need visual reading.
  textlessChars: 40,
} as const;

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
  // Both captures of one sentence reach the server within moments of each other. A copy
  // sent later is someone repeating what they heard, so it can never replace the original.
  echoReplaceMs: 5_000,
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

// Request budgets kept in the database so every server instance shares them.
// [limit, window in ms]. AI budgets count every request that calls a model.
const minute = 60_000,
  day = 24 * 60 * minute;
export const requestLimits = {
  aiPerMinute: [20, minute],
  aiPerDay: [400, day],
  aiPerIpDay: [1_500, day],
  ocrPagesPerDay: [200, day],
  // Guests are cheap to create, so the address caps what new accounts can add.
  ocrPagesPerIpDay: [600, day],
  roomsPerDay: [40, day],
  joinPerMinute: [20, minute],
  joinPerIpMinute: [60, minute],
  // Wrong room codes from one address before joining pauses for the window.
  joinMissesPerIp: [20, 10 * minute],
  exportsPerHour: [10, 60 * minute],
} as const satisfies Record<string, readonly [number, number]>;

// Personal data retention, run daily by the retention job. Keep the privacy policy in step.
export const retention = {
  // Guests with no room activity and no newer sign-in are erased with their sign-in.
  guestInactiveMs: 30 * day,
  // Raw transcripts from rooms that never reach a Memory.
  utteranceMs: day,
  // Rooms that never completed, measured from their last activity.
  unfinishedRoomMs: 30 * day,
  // Action logs outside rooms that are eligible for the training export.
  eventMs: 90 * day,
  // Upper bound of guests erased in one run, so the job stays within its time limit.
  guestBatch: 200,
} as const;

// Date of the privacy notice that consent records refer to. Change it when that text changes.
export const PRIVACY_VERSION = "2026-12-18";
