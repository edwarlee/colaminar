export const en = {
  guest: "Guest",
  ai: "AI",
  unavailable: "The AI service is unavailable. Please try again.",
  limited: "Too many requests. Please try again later.",
  drop: "Free fall",
  question:
    "We drop a 1 kg ball and a 3 kg ball together from the same height in a vacuum. Which lands first?",
  first: {
    heavy: "The 3 kg ball",
    light: "The 1 kg ball",
    equal: "They land together",
  },
  insight:
    "The 3 kg ball gets three times the pull, but it has three times the mass. Both balls gain speed at the same rate.",
  toss: "On the way up",
  transfer:
    "Still in a vacuum, we throw both balls straight up from the same height at the same speed. Which goes higher?",
  second: {
    light: "The 1 kg ball",
    equal: "They reach the same height",
    heavy: "The 3 kg ball",
  },
  connection:
    "Gravity still gives both balls the same downward acceleration. Both balls lose speed at the same rate, so they stop at the same height.",
  strength: {
    both: "You predicted equal motion both on the way down and on the way up.",
    first: "You correctly predicted that both balls would land together.",
    second: "You correctly predicted equal heights in the new situation.",
    neither: "You made a prediction for both directions of motion.",
  },
  practice: {
    both: "How air resistance can change the outcome.",
    first: "Why gravity slows both balls equally on the way up.",
    second: "Why a stronger pull doesn’t always mean faster acceleration.",
    neither: "How force and mass together determine acceleration.",
  },
};
export type DemoCopy = typeof en;
