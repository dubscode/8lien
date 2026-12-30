import { Effect } from 'effect';
import { SoundName } from './world';

// [wave, start Hz, end Hz, seconds, volume]
const VOICES: Record<
  SoundName,
  readonly [OscillatorType, number, number, number, number]
> = {
  shot: ['square', 520, 140, 0.09, 0.18],
  scatter: ['sawtooth', 300, 60, 0.22, 0.25],
  lance: ['sine', 900, 200, 0.35, 0.25],
  swing: ['triangle', 240, 520, 0.08, 0.15],
  empty: ['square', 120, 110, 0.05, 0.1],
  hit: ['square', 200, 90, 0.06, 0.12],
  kill: ['sawtooth', 320, 40, 0.3, 0.2],
  hurt: ['sawtooth', 160, 70, 0.2, 0.25],
  pickup: ['square', 520, 1040, 0.12, 0.14],
  door: ['triangle', 90, 160, 0.3, 0.14],
  denied: ['square', 150, 100, 0.18, 0.14],
  spit: ['sine', 500, 180, 0.18, 0.14],
  alert: ['sawtooth', 220, 330, 0.25, 0.14],
  roar: ['sawtooth', 110, 45, 0.7, 0.3]
};

export class Sounds {
  private context: AudioContext | null = null;

  readonly play = (name: SoundName) =>
    Effect.sync(() => {
      this.context ??= new AudioContext();
      const context = this.context;
      const [wave, from, to, seconds, volume] = VOICES[name];
      const now = context.currentTime;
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
    });

  readonly dispose = Effect.promise(
    async () => void (await this.context?.close())
  );
}
