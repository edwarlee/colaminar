// Voice activity detection on the audio thread. It drives the speaking indicator and
// speaking time, and it is the gate for transcription: the model only receives audio
// while someone speaks, plus a short lead-in so the first syllable is not lost.
const processor = `
const FRAME_SECONDS = 0.02, LEAD_IN = 15, HOLD = 35, ONSET = 3;
class VoiceActivity extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Float32Array(Math.round(sampleRate * FRAME_SECONDS));
    this.filled = 0;
    this.floor = 0.003;
    this.loud = 0;
    this.quiet = 0;
    this.open = false;
    this.capture = false;
    this.lead = [];
    this.levels = 0;
    this.count = 0;
    this.port.onmessage = (e) => { this.capture = !!e.data.capture; this.lead = []; };
  }
  send(frame) { this.port.postMessage({ type: "audio", pcm: frame }, [frame.buffer]); }
  analyse() {
    const frame = this.frame.slice();
    let energy = 0;
    for (let i = 0; i < frame.length; i++) energy += frame[i] * frame[i];
    const rms = Math.sqrt(energy / frame.length);
    // The noise floor falls quickly and rises slowly, so steady background noise stays below the gate.
    this.floor = rms < this.floor ? this.floor * 0.8 + rms * 0.2 : this.floor * 0.9995 + rms * 0.0005;
    this.floor = Math.max(this.floor, 0.0005);
    const speech = rms > Math.max(this.floor * 3, 0.01);
    if (speech) { this.loud++; this.quiet = 0; } else { this.quiet++; this.loud = 0; }
    if (!this.open && this.loud >= ONSET) {
      this.open = true;
      this.levels = 0;
      this.count = 0;
      this.port.postMessage({ type: "start" });
      if (this.capture) for (const earlier of this.lead) this.send(earlier);
      this.lead = [];
    }
    if (this.open) {
      if (speech) { this.levels += rms; this.count++; }
      if (this.capture) this.send(frame);
      if (this.quiet >= HOLD) {
        this.open = false;
        this.port.postMessage({ type: "end", level: Math.min(1, this.count ? this.levels / this.count : rms) });
      }
    } else if (this.capture) {
      this.lead.push(frame);
      if (this.lead.length > LEAD_IN) this.lead.shift();
    }
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input.length || !input[0]) return true;
    for (let i = 0; i < input[0].length; i++) {
      let sum = 0;
      for (let c = 0; c < input.length; c++) sum += input[c][i];
      this.frame[this.filled++] = sum / input.length;
      if (this.filled === this.frame.length) { this.analyse(); this.filled = 0; }
    }
    return true;
  }
}
registerProcessor("colaminar-voice-activity", VoiceActivity);
`;

export const SPEECH_RATE = 16_000;

// Linear resampling to the 16 kHz the speech models expect.
export function resample(input: Float32Array, rate: number) {
  if (rate === SPEECH_RATE) return input;
  const ratio = rate / SPEECH_RATE;
  const output = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < output.length; i++) {
    const position = i * ratio,
      index = Math.floor(position),
      a = input[index] ?? 0,
      b = input[index + 1] ?? a;
    output[i] = a + (b - a) * (position - index);
  }
  return output;
}

type Handlers = {
  speaking: (active: boolean) => void;
  // A finished speech segment with its average loudness, from 0 to 1.
  segment: (level: number) => void;
  audio: (pcm: Float32Array) => void;
};

export class VoiceActivity {
  private constructor(
    private context: AudioContext,
    private node: AudioWorkletNode,
    private source: MediaStreamAudioSourceNode,
  ) {}

  static async start(stream: MediaStream, on: Handlers) {
    const context = new AudioContext();
    try {
      if (context.state === "suspended") await context.resume();
      const url = URL.createObjectURL(
        new Blob([processor], { type: "text/javascript" }),
      );
      try {
        await context.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      const node = new AudioWorkletNode(context, "colaminar-voice-activity");
      const source = context.createMediaStreamSource(stream);
      node.port.onmessage = ({ data }) => {
        if (data.type === "start") on.speaking(true);
        else if (data.type === "end") {
          on.speaking(false);
          on.segment(data.level);
        } else on.audio(resample(data.pcm, context.sampleRate));
      };
      source.connect(node);
      // The processor writes no output. The connection only keeps the browser pulling audio.
      node.connect(context.destination);
      return new VoiceActivity(context, node, source);
    } catch (error) {
      void context.close();
      throw error;
    }
  }

  // Forward speech audio for transcription. Off, only the start and end of speech are reported.
  capture(enabled: boolean) {
    this.node.port.postMessage({ capture: enabled });
  }

  close() {
    this.node.port.onmessage = null;
    this.source.disconnect();
    this.node.disconnect();
    void this.context.close();
  }
}
