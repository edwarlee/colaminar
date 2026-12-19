import type { DemoCopy } from "./en";

export const de: DemoCopy = {
  notice: "Die Demo simuliert Lerngruppe und KI.",
  restart: "Demo neu starten",
  exit: "Demo beenden",
  you: "Du",
  thinking: "Überlegt",
  submitted: "Abgegeben",
  explaining: "Erklärt",
  typing: (name) => `${name} schreibt`,
  hello: "Schaffen wir vor der Prüfung noch eine Aufgabe?",
  welcome: "Erst abstimmen, dann vergleichen.",
  privateHint: "Alle antworten für sich.",
  drop: "Freier Fall",
  question:
    "Wir lassen im Vakuum zwei Kugeln mit 1 kg und 3 kg gleichzeitig aus gleicher Höhe fallen. Welche landet zuerst?",
  first: {
    heavy: "Die Kugel mit 3 kg",
    light: "Die Kugel mit 1 kg",
    equal: "Beide landen gleichzeitig",
  },
  confidence: (value) => `Sicherheit ${value}/5`,
  reviewing: "Die KI vergleicht die privaten Antworten…",
  diagnosis: {
    heavy: "Du hast auf die 3-kg-Kugel getippt.",
    light: "Du hast auf die 1-kg-Kugel getippt.",
    equal: "Du tippst auf Gleichstand. Das stimmt!",
  },
  coach: {
    teach: {
      low: "Du warst unsicher. Erzähl Leo mal, wie du darauf kommst.",
      mid: "Geh deine Überlegung mit Leo durch.",
      high: "Du bist dir sicher. Erklär Leo, warum.",
    },
    ask: {
      low: "Du warst unsicher. Frag Maya, was sich mit der Masse ändert.",
      mid: "Vergleiche deine Vermutung mit Mayas Erklärung.",
      high: "Du warst dir sicher. Hinterfrag mal Mayas Erklärung.",
    },
  },
  split: {
    teach: "Die Gruppe ist sich uneinig. Du und Leo seid jetzt ein Team.",
    ask: "Die Gruppe ist sich uneinig. Ich habe Maya gebeten, es zu erklären.",
  },
  opening: {
    teach: "Moment, zieht die Erde die Kugel mit 3 kg nicht stärker an?",
    ask: "Ich stell mir die 3 kg als drei verbundene Kugeln mit je 1 kg vor.",
  },
  prompt: {
    teach: "Wie würdest du es Leo erklären?",
    ask: "Was würdest du Maya fragen?",
  },
  replies: {
    teach: {
      force: "Ja, aber sie lässt sich auch dreimal so schwer beschleunigen.",
      bundle:
        "Wir verbinden im Fall drei Kugeln mit je 1 kg. Wieso sollten sie dann schneller fallen?",
    },
    ask: {
      force: "Zieht die Erde dann nicht dreimal so stark?",
      bundle: "Fallen die drei anders, wenn man sie verbindet?",
    },
  },
  answer: {
    force:
      "Genau. Dreimal so viel Kraft, aber auch dreimal so viel Masse. Die Beschleunigung bleibt gleich.",
    bundle:
      "Die Erde zieht an jeder Kugel. Die Kraft pro Kilo bleibt gleich, auch wenn wir sie verbinden.",
  },
  followUp:
    "Also Gleichstand. Aber warum fällt eine Feder langsamer als eine Münze?",
  resolution:
    "Die Luft bremst die Feder stärker. Ohne Luft landen beide gleichzeitig.",
  test: "Beide Kugeln fallen lassen",
  landed: "Beide landen gleichzeitig.",
  insight:
    "Bei dreifacher Masse zieht die Erde dreimal so stark. Darum ist die Beschleunigung für beide Kugeln gleich.",
  replayMotion: "Noch mal abspielen",
  nextQuestion: "Nächste Aufgabe",
  toss: "Auf dem Weg nach oben",
  transfer:
    "Im Vakuum werfen wir beide Kugeln senkrecht nach oben. Starthöhe und Tempo sind gleich. Welche steigt höher?",
  second: {
    light: "Die Kugel mit 1 kg",
    equal: "Beide steigen gleich hoch",
    heavy: "Die Kugel mit 3 kg",
  },
  check: "Antwort prüfen",
  review: {
    light:
      "Die Erde zieht die leichtere Kugel schwächer an, aber sie lässt sich auch leichter abbremsen.",
    heavy:
      "Die schwerere Kugel ist träger, aber die Erde zieht sie auch stärker an.",
    equal: "Beide Kugeln steigen gleich hoch.",
  },
  connection:
    "Wie Maya erklärt hat, ist die Fallbeschleunigung für beide gleich. Beim Aufstieg verlieren sie gleich schnell an Tempo und erreichen dieselbe Höhe.",
  seeMemory: "Session-Memory ansehen",
  concepts: "Freier Fall, Masse und Beschleunigung",
  local: "Deine Demo-Antworten bleiben in diesem Tab.",
  takeaway: "Aus der Diskussion",
  strength: {
    both: "Du hast die Landung und die Wurfhöhe richtig eingeschätzt.",
    first:
      "Du hast richtig vorhergesagt, dass beide Kugeln gleichzeitig landen.",
    second:
      "Du hast richtig vorhergesagt, dass beide Kugeln gleich hoch steigen.",
    force: "Du hast gefragt, wie sich die Schwerkraft mit der Masse ändert.",
    bundle:
      "Du hast nachgefragt, was die Verbindung zwischen den Kugeln ändert.",
  },
  practice: {
    both: "Wie der Luftwiderstand das Ergebnis verändern kann.",
    first:
      "Warum die Schwerkraft beide Kugeln beim Aufstieg gleich stark abbremst.",
    second:
      "Warum eine größere Kraft nicht immer zu mehr Beschleunigung führt.",
    neither: "Wie Kraft und Masse zusammen die Beschleunigung bestimmen.",
  },
  next: {
    both: "Vergleiche ein glattes und ein zerknülltes Blatt Papier beim Fallen. Was passiert in Luft, was im Vakuum?",
    first:
      "Skizziere für beide Kugeln den Verlauf der Geschwindigkeit bis zum höchsten Punkt.",
    second:
      "Erklär jemandem den freien Fall mit Mayas Beispiel der drei Kugeln.",
    neither:
      "Vergleiche die Kraft pro Kilogramm bei beiden Kugeln. Welche landet zuerst?",
  },
  invite: "Bring deine Lerngruppe mit",
  invitation:
    "Wähl ein Thema für die nächste Prüfung und teile den Raumcode mit deiner Lerngruppe.",
  create: "Lernraum erstellen",
  join: "Raum beitreten",
  replay: "Demo wiederholen",
};
