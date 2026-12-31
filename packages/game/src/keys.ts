import { assign, fromCallback, setup } from 'xstate';
import { Effect } from 'effect';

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
  use: 'Use a terminal',
  next: 'Next weapon',
  medkit: 'Use a medkit',
  stim: 'Use a stim',
  pack: 'Pack',
  map: 'Map'
};

export type Action = keyof typeof ACTIONS;
export type Bindings = Record<Action, string[]>;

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

// Keys with a fixed job: pause, choosing in a screen, moving focus and the weapon slots.
const FIXED = /^(Escape|Enter|NumpadEnter|Tab|Digit[1-5])$/;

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
  (Object.keys(ACTIONS) as Action[]).find((action) =>
    keys[action].includes(code)
  );

// A key has one job: giving it to an action takes it from the action that had it.
function bind(keys: Bindings, action: Action, code: string): Bindings {
  const next = { ...keys };
  for (const other of Object.keys(ACTIONS) as Action[]) {
    next[other] = keys[other].filter((held) => held !== code);
  }
  next[action] = [code];
  return next;
}

const STORE = '8lien-keys';

// The keys this browser saved, on top of the defaults. A missing or broken save gives the defaults.
export const loadKeys = Effect.sync((): Bindings => {
  const keys = structuredClone(DEFAULT_KEYS);
  if (typeof localStorage === 'undefined') return keys;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORE) ?? '{}');
    for (const action of Object.keys(ACTIONS) as Action[]) {
      const codes = (saved as Record<string, unknown>)?.[action];
      if (
        Array.isArray(codes) &&
        codes.every((code) => typeof code === 'string')
      ) {
        keys[action] = codes;
      }
    }
  } catch {
    return structuredClone(DEFAULT_KEYS);
  }
  return keys;
});

const storeKeys = (keys: Bindings) =>
  Effect.sync(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(keys));
    } catch {
      // A browser that refuses storage keeps the keys for this visit only.
    }
  });

type KeysEvent =
  | { type: 'REBIND'; action: Action }
  | { type: 'KEY'; code: string }
  | { type: 'CANCEL' }
  | { type: 'RESET' };

// The player's keys: at rest, or waiting for the key that an action moves to.
export const keysMachine = setup({
  types: {
    context: {} as { keys: Bindings; action: Action | null },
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
    store: ({ context }) => Effect.runSync(storeKeys(context.keys))
  },
  guards: {
    fixed: ({ event }) => event.type === 'KEY' && FIXED.test(event.code)
  }
}).createMachine({
  id: 'keys',
  context: () => ({ keys: Effect.runSync(loadKeys), action: null }),
  initial: 'idle',
  states: {
    idle: {
      on: {
        REBIND: {
          target: 'listening',
          actions: assign({ action: ({ event }) => event.action })
        },
        RESET: {
          actions: [
            assign({ keys: () => structuredClone(DEFAULT_KEYS) }),
            'store'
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
