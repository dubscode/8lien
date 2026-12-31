import { assign, fromCallback, setup } from 'xstate';
import { Effect, Option, Schema } from 'effect';

// Every control the player can move to another key, with the name the pack shows for it.
export const ACTIONS = {
  forward: 'Forward',
  back: 'Back',
  left: 'Step left',
  right: 'Step right',
  turnLeft: 'Turn left',
  turnRight: 'Turn right',
  jump: 'Jump',
  crouch: 'Crouch',
  fire: 'Fire',
  use: 'Use',
  next: 'Next weapon',
  medkit: 'Use a medkit',
  stim: 'Use a stim',
  pack: 'Pack',
  map: 'Map'
};

export type Action = keyof typeof ACTIONS;
export type Bindings = Readonly<Record<Action, readonly string[]>>;

export const ACTION_IDS = Object.keys(ACTIONS) as Action[];

export const DEFAULT_KEYS: Bindings = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA'],
  right: ['KeyD'],
  turnLeft: ['ArrowLeft'],
  turnRight: ['ArrowRight'],
  jump: ['Space'],
  crouch: ['KeyC', 'ShiftLeft'],
  fire: ['KeyF', 'ControlLeft'],
  use: ['KeyE'],
  next: ['KeyQ'],
  medkit: ['KeyH'],
  stim: ['KeyG'],
  pack: ['KeyI'],
  map: ['KeyM']
};

// The weapon slot that a number key picks, or 0 for any other key.
export const slotOf = (code: string) =>
  /^Digit[1-6]$/.test(code) ? Number(code.slice(5)) : 0;

// Keys with a fixed job: pause, choosing in a screen, moving focus and the weapon slots.
const fixed = (code: string) =>
  slotOf(code) > 0 || /^(Escape|Enter|NumpadEnter|Tab)$/.test(code);

const NAMES: Record<string, string> = {
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  ShiftLeft: 'Left Shift',
  ShiftRight: 'Right Shift',
  ControlLeft: 'Left Ctrl',
  ControlRight: 'Right Ctrl',
  AltLeft: 'Left Alt',
  AltRight: 'Right Alt'
};

export const keyName = (code: string) =>
  NAMES[code] ?? code.replace(/^(Key|Digit)/, '');

export const keyNames = (keys: Bindings, action: Action) =>
  keys[action].map(keyName).join(' or ') || 'No key';

export const actionFor = (keys: Bindings, code: string) =>
  ACTION_IDS.find((action) => keys[action].includes(code));

// A key has one job: giving it to an action takes it from the action that had it.
const bind = (keys: Bindings, action: Action, code: string): Bindings => ({
  ...mapKeys((other) => keys[other].filter((held) => held !== code)),
  [action]: [code]
});

const mapKeys = (pick: (action: Action) => readonly string[]) =>
  Object.fromEntries(
    ACTION_IDS.map((action) => [action, pick(action)])
  ) as Bindings;

const STORE = '8lien-keys';

const decodeSaved = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown))
);
const decodeCodes = Schema.decodeUnknownOption(Schema.Array(Schema.String));

// The keys this browser saved, on top of the defaults. A missing or broken save gives the defaults.
const loadKeys = Effect.sync((): Bindings => {
  if (typeof localStorage === 'undefined') return DEFAULT_KEYS;
  const saved = Option.getOrElse(
    decodeSaved(localStorage.getItem(STORE) ?? '{}'),
    (): Record<string, unknown> => ({})
  );
  return mapKeys((action) =>
    Option.getOrElse(decodeCodes(saved[action]), () => DEFAULT_KEYS[action])
  );
});

const storeKeys = (keys: Bindings) =>
  Effect.sync(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(keys));
    } catch {
      // A browser that refuses storage keeps the keys for this visit only.
    }
  });

const FLICKER_STORE = '8lien.flicker';

// Flickering and flashing lights: what this browser saved, else off for a player who asked their system for less motion.
const loadFlicker = Effect.sync((): boolean => {
  if (typeof localStorage === 'undefined') return true;
  const saved = localStorage.getItem(FLICKER_STORE);
  return saved
    ? saved === 'on'
    : !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
});

const storeFlicker = (flicker: boolean) =>
  Effect.sync(() => {
    try {
      localStorage.setItem(FLICKER_STORE, flicker ? 'on' : 'off');
    } catch {
      // A browser that refuses storage keeps the choice for this visit only.
    }
  });

type KeysEvent =
  | { type: 'FLICKER' }
  | { type: 'REBIND'; action: Action }
  | { type: 'KEY'; code: string }
  | { type: 'CANCEL' }
  | { type: 'RESET' };

// The player's keys and light setting: at rest, or waiting for the key that an action moves to.
export const keysMachine = setup({
  types: {
    context: {} as {
      keys: Bindings;
      action: Action | null;
      flicker: boolean;
    },
    events: {} as KeysEvent
  },
  actors: {
    // Takes the next key press before the game or a screen can act on it.
    listen: fromCallback<KeysEvent>(({ sendBack }) => {
      const onKey = (event: KeyboardEvent) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        sendBack(
          event.code === 'Escape'
            ? { type: 'CANCEL' }
            : { type: 'KEY', code: event.code }
        );
      };
      window.addEventListener('keydown', onKey, true);
      return () => window.removeEventListener('keydown', onKey, true);
    })
  },
  actions: {
    store: ({ context }) => Effect.runSync(storeKeys(context.keys)),
    storeFlicker: ({ context }) => Effect.runSync(storeFlicker(context.flicker))
  },
  guards: {
    fixed: ({ event }) => event.type === 'KEY' && fixed(event.code)
  }
}).createMachine({
  id: 'keys',
  context: () => ({
    keys: Effect.runSync(loadKeys),
    action: null,
    flicker: Effect.runSync(loadFlicker)
  }),
  initial: 'idle',
  states: {
    idle: {
      on: {
        REBIND: {
          target: 'listening',
          actions: assign({ action: ({ event }) => event.action })
        },
        RESET: {
          actions: [assign({ keys: DEFAULT_KEYS }), 'store']
        },
        FLICKER: {
          actions: [
            assign({ flicker: ({ context }) => !context.flicker }),
            'storeFlicker'
          ]
        }
      }
    },
    listening: {
      invoke: { src: 'listen' },
      on: {
        KEY: [
          { guard: 'fixed' },
          {
            target: 'idle',
            actions: [
              assign({
                keys: ({ context, event }) =>
                  context.action
                    ? bind(context.keys, context.action, event.code)
                    : context.keys,
                action: null
              }),
              'store'
            ]
          }
        ],
        CANCEL: { target: 'idle', actions: assign({ action: null }) }
      }
    }
  }
});
