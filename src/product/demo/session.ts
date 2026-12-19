import type {
  CheckIn,
  Message,
  PersonalWork,
  RecordView,
  RoomView,
} from "@/lib/contracts";
import type { Choice, Reflection, Speaker } from "@/lib/demo";
import type { Locale, Messages } from "@/lib/i18n";
import type { DemoCopy } from "./en";

export const visitor = "visitor";
export type Round = PersonalWork & {
  answer: Choice;
  confidence: number;
  cue: string;
  partners?: CheckIn[];
  check?: CheckIn;
  takeaway?: string;
};
export type Study = {
  startedAt?: number;
  index: 0 | 1;
  rounds: Round[];
  split?: boolean;
  finished?: { date: string; notes?: Reflection };
};
export const start: Study = { index: 0, rounds: [] };

// The phase is derived from completed work. No timers, invented check-ins,
// or second set of controls advance this room.
export function phaseOf(study: Study) {
  if (study.finished) return "COMPLETED";
  const round = study.rounds[study.index];
  if (!round) return "DIAGNOSTIC_SUBMIT";
  return round.partners ? "COMPREHENSION_CHECK" : "PEER_EXPLAIN";
}

export function checkIns(round?: Round) {
  const all = [
    ...(round?.partners ?? []),
    ...(round?.check ? [round.check] : []),
  ];
  return {
    checks: all.length,
    mastery: all.length
      ? all.filter((value) => value === "Got it").length / all.length
      : 0,
  };
}

export function roomView(
  study: Study,
  messages: Message[],
  d: DemoCopy,
  m: Messages,
  locale: Locale,
): RoomView {
  const { index, rounds, startedAt } = study;
  const round = rounds[index];
  const options = index ? d.second : d.first;
  const title = m.home.demoTopic;
  const member = (id: string, name: string, tone: number) => ({
    id,
    name,
    tone,
    online: true,
    voice: "off",
  });
  const explainer = round?.answer === "equal" ? visitor : "Maya";
  const members = [
    member(visitor, d.guest, 0),
    member("Maya", "Maya (" + d.ai + ")", 1),
    member("Leo", "Leo (" + d.ai + ")", 3),
  ];
  return {
    id: "demo",
    code: "",
    host: visitor,
    title,
    plan: {
      subject: title,
      subject_tags: [],
      startedAt,
      mode: "Learn",
      concepts: [
        {
          name: d.drop,
          question: d.question,
          intro: "",
          difficulty: m.modes.Learn,
          options: Object.values(d.first),
        },
        {
          name: d.toss,
          question: d.transfer,
          intro: "",
          difficulty: m.stage.problemKind.Verification,
          practice: "Verification",
          options: Object.values(d.second),
        },
      ],
    },
    phase: phaseOf(study),
    version: index,
    index,
    pdf: false,
    materials: [],
    language: locale === "de" ? "de" : "en",
    members,
    messages,
    submitted: (study.split === undefined ? 0 : 2) + Number(!!round),
    answered: !!round,
    personal: round && {
      answer: options[round.answer],
      correctAnswer: options.equal,
      feedback: round.feedback,
      revision: round.revision,
      thread: round.thread,
    },
    spotlight: round
      ? {
          explainer,
          partners: members
            .map((member) => member.id)
            .filter((id) => id !== explainer),
          cue: round.cue,
          misconceptions: [],
        }
      : null,
    check: round?.check ?? null,
    takeaway: round?.takeaway ?? "",
    ...checkIns(round),
    memoryId: null,
    signals: [],
    locked: true,
    retry: false,
  };
}

export function memoryView(
  study: Study,
  room: RoomView,
  d: DemoCopy,
): RecordView {
  const { rounds, finished } = study;
  const { date, notes } = finished!;
  const [first, second] = rounds;
  const outcome =
    first?.answer === "equal"
      ? second?.answer === "equal"
        ? "both"
        : "first"
      : second?.answer === "equal"
        ? "second"
        : "neither";
  const concepts = rounds.map((round, i) => {
    const concept = room.plan.concepts[i];
    const options = i ? d.second : d.first;
    const insight = i ? d.connection : d.insight;
    const { checks, mastery } = checkIns(round);
    const concept_id = "c" + (i + 1);
    return {
      concept_id,
      summary: {
        concept_id,
        name: concept.name,
        difficulty: concept.difficulty,
        group_mastery_score: mastery,
        check_in_count: checks,
        key_takeaway: i === 0 && notes ? notes.takeaway : insight,
      },
      qa: {
        concept_id,
        question: concept.question,
        ideal_answer: insight,
        misconceptions_resolved: [],
      },
      review: {
        question: concept.question,
        options: concept.options,
        answer: options[round.answer],
        correctAnswer: options.equal,
        verdict: round.answer === "equal" ? "Correct" : "Incorrect",
        revision: round.revision,
      } as const,
    };
  });
  return {
    id: room.id,
    date,
    discussion: null,
    reviews: Object.fromEntries(concepts.map((c) => [c.concept_id, c.review])),
    summary: {
      session_title: room.title,
      subject: room.plan.subject,
      subject_tags: [],
      schema_version: "v1",
      concepts_covered: concepts.map((c) => c.summary),
      qa_pairs: concepts.map((c) => c.qa),
      peer_explanations: [],
      participant_profiles: [
        {
          user_id: visitor,
          strengths:
            second || first?.answer === "equal" ? [d.strength[outcome]] : [],
          weaknesses: second
            ? [d.practice[outcome]]
            : first && first.answer !== "equal"
              ? [d.practice.second]
              : [],
          recommended_next_topics: notes ? [notes.next] : [],
        },
      ],
    },
  };
}

export function speakers(text: string, quoted?: string | null): Speaker[] {
  if (/@ai\b/i.test(text)) return ["AI"];
  const maya = /\bmaya\b/i.test(text);
  const leo = /\bleo\b/i.test(text);
  if (maya !== leo) return [maya ? "Maya" : "Leo"];
  if (!maya && (quoted === "Leo" || quoted === "Maya" || quoted === "AI"))
    return [quoted];
  return ["Maya", "Leo"];
}
