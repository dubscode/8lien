import { Effect } from 'effect';
import { SoundName } from './world';
import { Theme } from './level';

// [wave, start Hz, end Hz, seconds, volume]
type Voice = readonly [OscillatorType, number, number, number, number];

// A sound is one or two voices played together.
const VOICES: Record<SoundName, readonly Voice[]> = {
  shot: [
    ['square', 520, 140, 0.09, 0.16],
    ['sawtooth', 90, 50, 0.12, 0.14]
  ],
  scatter: [
    ['sawtooth', 300, 60, 0.22, 0.22],
    ['square', 70, 40, 0.3, 0.2]
  ],
  lance: [
    ['sine', 900, 200, 0.35, 0.22],
    ['triangle', 450, 100, 0.4, 0.14]
  ],
  flame: [
    ['sawtooth', 140, 90, 0.12, 0.1],
    ['square', 60, 45, 0.12, 0.08]
  ],
  swing: [['triangle', 240, 520, 0.08, 0.15]],
  empty: [['square', 120, 110, 0.05, 0.1]],
  hit: [['square', 200, 90, 0.06, 0.12]],
  kill: [
    ['sawtooth', 320, 40, 0.3, 0.18],
    ['square', 160, 30, 0.35, 0.1]
  ],
  hurt: [['sawtooth', 160, 70, 0.2, 0.25]],
  pickup: [['square', 520, 1040, 0.12, 0.14]],
  door: [
    ['triangle', 90, 160, 0.3, 0.14],
    ['sawtooth', 45, 60, 0.3, 0.08]
  ],
  denied: [['square', 150, 100, 0.18, 0.14]],
  spit: [['sine', 500, 180, 0.18, 0.14]],
  alert: [['sawtooth', 220, 330, 0.25, 0.14]],
  roar: [
    ['sawtooth', 110, 45, 0.7, 0.28],
    ['square', 70, 35, 0.8, 0.16]
  ],
  ping: [['sine', 1400, 1250, 0.09, 0.1]],
  heart: [['sine', 70, 40, 0.14, 0.3]],
  levelup: [
    ['square', 440, 880, 0.3, 0.14],
    ['triangle', 660, 1320, 0.35, 0.12]
  ],
  scrap: [['square', 300, 180, 0.1, 0.12]],
  hatch: [['sawtooth', 80, 220, 0.6, 0.16]],
  leap: [['sawtooth', 500, 900, 0.15, 0.12]],
  secret: [
    ['triangle', 330, 660, 0.4, 0.14],
    ['sine', 495, 990, 0.45, 0.1]
  ],
  buy: [['square', 660, 990, 0.14, 0.12]],
  smash: [
    ['sawtooth', 180, 50, 0.2, 0.2],
    ['square', 90, 40, 0.25, 0.14]
  ]
};

// The low note each kind of deck hums at.
const HUM: Record<Theme, number> = { station: 55, reactor: 41, hive: 36 };
const HUM_VOLUME = 0.05;

export class Sounds {
  private context: AudioContext | null = null;
  private hum: OscillatorNode[] = [];
  private level: GainNode | null = null;

  private audio() {
    return (this.context ??= new AudioContext());
  }

  readonly play = (name: SoundName) =>
    Effect.sync(() => {
      const context = this.audio();
      const now = context.currentTime;
      for (const [wave, from, to, seconds, volume] of VOICES[name]) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = wave;
        oscillator.frequency.setValueAtTime(from, now);
        oscillator.frequency.exponentialRampToValueAtTime(to, now + seconds);
        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(now);
        oscillator.stop(now + seconds);
      }
    });

  // The hum of the deck: two low notes a little apart, so they beat slowly against each other.
  readonly ambience = (theme: Theme) =>
    Effect.sync(() => {
      const context = this.audio();
      this.hum.forEach((voice) => voice.stop());
      const gain = context.createGain();
      gain.gain.value = HUM_VOLUME;
      this.level = gain;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 220;
      filter.connect(gain).connect(context.destination);
      this.hum = [HUM[theme], HUM[theme] * 1.012, HUM[theme] * 2.01].map(
        (pitch, index) => {
          const voice = context.createOscillator();
          voice.type = index === 2 ? 'triangle' : 'sawtooth';
          voice.frequency.value = pitch;
          voice.connect(filter);
          voice.start();
          return voice;
        }
      );
    });

  // The hum stops while the game is paused.
  readonly running = (running: boolean) =>
    Effect.sync(() => {
      if (this.level) this.level.gain.value = running ? HUM_VOLUME : 0;
    });

  readonly dispose = Effect.promise(
    async () => void (await this.context?.close())
  );
}
