import { assign, fromPromise, setup } from 'xstate';

import { PlayerSave, SaveGame } from './save';
import { LEVELS } from './levels';
import { newPlayer } from './world';

export interface Begin {
  level: number;
  carried: PlayerSave;
  save: SaveGame | null;
}

interface FlowContext {
  // The last game that reached the save store, or null when there is none.
  saved: SaveGame | null;
  level: number;
  carried: PlayerSave;
  restore: SaveGame | null;
  notice: string;
  kills: number;
  seconds: number;
}

type FlowEvent =
  | { type: 'NEW' }
  | { type: 'CONTINUE' }
  | { type: 'BEGIN' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'PACK' }
  | { type: 'MAP' }
  | { type: 'DIED' }
  | { type: 'EXIT'; save: SaveGame }
  | { type: 'NEXT' }
  | { type: 'QUIT' }
  | { type: 'SAVE'; save: SaveGame; quiet?: boolean };

// The screens of the game on one side and the writing of saves on the other, so a save never freezes play.
export const flowMachine = setup({
  types: { context: {} as FlowContext, events: {} as FlowEvent },
  actors: {
    loadSave: fromPromise<SaveGame | null>(async () => null),
    writeSave: fromPromise<SaveGame, SaveGame>(async ({ input }) => input),
    clearSave: fromPromise<void>(async () => {})
  },
  actions: {
    beginLevel: (_, begin: Begin) => void begin,
    setRunning: (_, running: boolean) => void running
  },
  guards: {
    hasSave: ({ context }) => context.saved !== null,
    lastLevel: ({ context }) => context.level === LEVELS.length - 1
  }
}).createMachine({
  id: 'flow',
  type: 'parallel',
  context: {
    saved: null,
    level: 0,
    carried: newPlayer(),
    restore: null,
    notice: '',
    kills: 0,
    seconds: 0
  },
  states: {
    screen: {
      initial: 'boot',
      states: {
        boot: {
          invoke: {
            src: 'loadSave',
            onDone: {
              target: 'title',
              actions: assign({ saved: ({ event }) => event.output })
            },
            onError: {
              target: 'title',
              actions: assign({ notice: 'Your saved game could not be read.' })
            }
          }
        },
        title: {
          on: {
            NEW: {
              target: 'briefing',
              actions: assign({
                level: 0,
                carried: newPlayer(),
                restore: null,
                notice: ''
              })
            },
            CONTINUE: {
              guard: 'hasSave',
              target: 'playing',
              actions: assign(({ context }) => ({
                level: context.saved!.level,
                restore: context.saved,
                notice: ''
              }))
            }
          }
        },
        briefing: { on: { BEGIN: 'playing', QUIT: 'title' } },
        playing: {
          entry: {
            type: 'beginLevel',
            params: ({ context }) => ({
              level: context.level,
              carried: context.carried,
              save: context.restore
            })
          },
          initial: 'active',
          states: {
            active: {
              entry: { type: 'setRunning', params: true },
              exit: { type: 'setRunning', params: false },
              on: { PAUSE: 'paused', PACK: 'pack', MAP: 'map' }
            },
            paused: { on: { RESUME: 'active', PAUSE: 'active' } },
            pack: { on: { RESUME: 'active', PACK: 'active' } },
            map: { on: { RESUME: 'active', MAP: 'active' } }
          },
          on: {
            DIED: 'dead',
            QUIT: 'title',
            EXIT: [
              {
                guard: 'lastLevel',
                target: 'ending',
                actions: assign(({ event }) => ({
                  kills: event.save.kills,
                  seconds: event.save.seconds
                }))
              },
              {
                target: 'complete',
                actions: assign(({ event }) => ({
                  carried: event.save.player,
                  kills: event.save.kills,
                  seconds: event.save.seconds
                }))
              }
            ]
          }
        },
        complete: {
          on: {
            NEXT: {
              target: 'briefing',
              actions: assign(({ context }) => ({
                level: context.level + 1,
                restore: null
              }))
            }
          }
        },
        dead: {
          on: {
            CONTINUE: {
              guard: 'hasSave',
              target: 'playing',
              actions: assign(({ context }) => ({
                level: context.saved!.level,
                restore: context.saved
              }))
            },
            QUIT: 'title'
          }
        },
        ending: {
          invoke: {
            src: 'clearSave',
            onDone: { actions: assign({ saved: null }) },
            onError: {}
          },
          on: { QUIT: 'title' }
        }
      }
    },
    storage: {
      initial: 'idle',
      states: {
        idle: {
          on: {
            SAVE: {
              target: 'saving',
              actions: assign({
                notice: ({ event }) => (event.quiet ? '' : 'Saving...')
              })
            }
          }
        },
        saving: {
          invoke: {
            src: 'writeSave',
            input: ({ event }) => {
              if (event.type !== 'SAVE') throw new Error('Nothing to save');
              return event.save;
            },
            onDone: {
              target: 'idle',
              actions: assign(({ context, event }) => ({
                notice: context.notice && 'Game saved',
                saved: event.output
              }))
            },
            onError: {
              target: 'idle',
              actions: assign({ notice: 'The game could not be saved.' })
            }
          }
        }
      }
    }
  }
});
