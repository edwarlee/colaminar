// Only visitor choices and the position in the script live here. In particular,
// there are no classmate answer keys, room IDs, persistence or transport.
export type Choice = "heavy" | "light" | "equal";
export type Reply = "force" | "bundle";
type First = { answer: Choice; confidence: number };
type Discussion = First & { reply: Reply };
export type RecordOfStudy = Discussion & { transfer: Choice };

export type Session =
  | { phase: "private"; peers: number }
  | (First & { phase: "submitted"; peers: number })
  | (First & { phase: "opening" | "reply" })
  | (Discussion & { phase: "exchange"; lines: number })
  | (Discussion & { phase: "ready" })
  | (Discussion & { phase: "falling" | "drop" })
  | (Discussion & { phase: "check" })
  | (RecordOfStudy & { phase: "rising" | "result" })
  | (RecordOfStudy & { phase: "memory" });

export const start: Session = { phase: "private", peers: 0 };

export type Action =
  | ({ type: "submit" } & First)
  | { type: "reply"; reply: Reply }
  | { type: "drop" }
  | { type: "check" }
  | { type: "verify"; transfer: Choice }
  | { type: "memory" }
  | { type: "tick"; expected: Session };

export function delay(state: Session): number | undefined {
  switch (state.phase) {
    case "private":
      return [2900, 3700][state.peers];
    case "submitted":
      return state.peers < 2 ? 1350 : 1150;
    case "opening":
      return 2400;
    case "exchange":
      return [3200, 2450, 3000][state.lines];
    case "falling":
    case "rising":
      return 1280;
  }
}

export function transition(state: Session, action: Action): Session {
  if (action.type === "tick" && action.expected !== state) return state;
  switch (state.phase) {
    case "private":
      if (action.type === "submit")
        return {
          phase: "submitted",
          peers: state.peers,
          answer: action.answer,
          confidence: action.confidence,
        };
      if (action.type === "tick" && state.peers < 2)
        return { ...state, peers: state.peers + 1 };
      break;
    case "submitted":
      if (action.type === "tick")
        return state.peers < 2
          ? { ...state, peers: state.peers + 1 }
          : {
              phase: "opening",
              answer: state.answer,
              confidence: state.confidence,
            };
      break;
    case "opening":
      if (action.type === "tick") return { ...state, phase: "reply" };
      break;
    case "reply":
      if (action.type === "reply")
        return { ...state, phase: "exchange", lines: 0, reply: action.reply };
      break;
    case "exchange":
      if (action.type === "tick")
        return state.lines < 2
          ? { ...state, lines: state.lines + 1 }
          : {
              phase: "ready",
              answer: state.answer,
              confidence: state.confidence,
              reply: state.reply,
            };
      break;
    case "ready":
      if (action.type === "drop") return { ...state, phase: "falling" };
      break;
    case "falling":
      if (action.type === "tick") return { ...state, phase: "drop" };
      break;
    case "drop":
      if (action.type === "check") return { ...state, phase: "check" };
      break;
    case "check":
      if (action.type === "verify")
        return { ...state, phase: "rising", transfer: action.transfer };
      break;
    case "rising":
      if (action.type === "tick") return { ...state, phase: "result" };
      break;
    case "result":
      if (action.type === "memory") return { ...state, phase: "memory" };
  }
  return state;
}

export function coaching({ answer, confidence }: First) {
  return {
    role: answer === "equal" ? "teach" : "ask",
    certainty: confidence <= 2 ? "low" : confidence === 3 ? "mid" : "high",
  } as const;
}

export function performanceFor({ answer, transfer }: RecordOfStudy) {
  if (answer === "equal") return transfer === "equal" ? "both" : "first";
  return transfer === "equal" ? "second" : "neither";
}
