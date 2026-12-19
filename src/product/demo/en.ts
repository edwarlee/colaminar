// Keep choices in the same order across locales. The machine stores only keys.
export const en = {
  notice: "Demo with simulated classmates and AI",
  restart: "Restart demo",
  exit: "Exit demo",
  you: "You",
  thinking: "Thinking",
  submitted: "Submitted",
  explaining: "Explaining",
  typing: (name: string) => `${name} is typing`,
  hello: "Can we do one more before the exam?",
  welcome: "Let’s vote first, then compare.",
  privateHint: "Everyone answers on their own.",
  drop: "Free fall",
  question:
    "We drop a 1 kg ball and a 3 kg ball together from the same height in a vacuum. Which lands first?",
  first: {
    heavy: "The 3 kg ball",
    light: "The 1 kg ball",
    equal: "They land together",
  },
  confidence: (value: number) => `Confidence ${value}/5`,
  reviewing: "Comparing private answers…",
  diagnosis: {
    heavy: "You picked the 3 kg ball.",
    light: "You picked the 1 kg ball.",
    equal: "You’re right about the tie.",
  },
  coach: {
    teach: {
      low: "Even if you’re unsure, try explaining your hunch.",
      mid: "Talk it through to test your reasoning.",
      high: "You sound confident. Help Leo see why.",
    },
    ask: {
      low: "Since you’re unsure, ask what changes with mass.",
      mid: "Does a stronger pull guarantee a win?",
      high: "You sound confident. Challenge her reasoning.",
    },
  },
  split: {
    teach: "The group is split, so I’ve paired you with Leo.",
    ask: "The group is split, so I’ve asked Maya to explain.",
  },
  opening: {
    teach: "Wait, doesn’t gravity pull harder on the 3 kg ball?",
    ask: "I picture the 3 kg ball as three 1 kg balls clipped together.",
  },
  prompt: {
    teach: "How would you explain it to Leo?",
    ask: "What would you ask Maya?",
  },
  replies: {
    teach: {
      force: "Yes, but it’s also three times as hard to speed up.",
      bundle:
        "Imagine clipping three falling 1 kg balls together. Why would they fall any faster?",
    },
    ask: {
      force: "Wouldn’t gravity pull three times as hard?",
      bundle: "Does clipping them together change how they fall?",
    },
  },
  answer: {
    force:
      "Right. Three times the pull, but three times the mass to move. Same acceleration.",
    bundle:
      "Each part gets its own pull from gravity. Clip them together and the pull per kilo stays the same.",
  },
  followUp:
    "Oh, so it’s a tie. Then why does a feather fall slower than a coin?",
  resolution:
    "Air slows the feather down more. Take the air away and they land together.",
  test: "Drop both balls",
  landed: "They land together.",
  insight:
    "The 3 kg ball gets three times the pull, but it has three times the mass. Both balls gain speed at the same rate.",
  replayMotion: "Replay motion",
  nextQuestion: "Try another situation",
  toss: "On the way up",
  transfer:
    "Still in a vacuum, we throw both balls straight up from the same height at the same speed. Which goes higher?",
  second: {
    light: "The 1 kg ball",
    equal: "They reach the same height",
    heavy: "The 3 kg ball",
  },
  check: "Check my answer",
  review: {
    light: "A weaker pull is enough to slow the lighter ball.",
    heavy: "The heavier ball is harder to slow, but gravity pulls harder too.",
    equal: "You called it.",
  },
  connection:
    "Maya’s idea works on the way up too. Both balls lose speed at the same rate, so they stop at the same height.",
  seeMemory: "View Session Memory",
  concepts: "Free fall, mass and acceleration",
  local: "Your demo answers stay in this tab.",
  takeaway: "From the discussion",
  strength: {
    both: "You predicted equal motion both on the way down and on the way up.",
    first: "You correctly predicted that both balls would land together.",
    second: "You correctly predicted equal heights in the new situation.",
    force: "You asked how the gravitational pull changes with mass.",
    bundle: "You tested Maya’s idea by asking what the clips change.",
  },
  practice: {
    both: "How air resistance can change the outcome.",
    first: "Why gravity slows both balls equally on the way up.",
    second: "Why a stronger pull doesn’t always mean faster acceleration.",
    neither: "How force and mass together determine acceleration.",
  },
  next: {
    both: "Compare a flat sheet of paper with a crumpled one, first in air and then in a vacuum.",
    first: "Sketch each ball’s speed every second until it reaches its peak.",
    second: "Explain the drop to a friend using Maya’s three-ball example.",
    neither:
      "Compare the force per kilogram on each ball, then predict the drop again.",
  },
  invite: "Bring your study group",
  invitation:
    "Pick a topic for your next exam and share the room code with friends.",
  create: "Create a study room",
  join: "Join a room",
  replay: "Replay demo",
};
export type DemoCopy = typeof en;
