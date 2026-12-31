import { assign, fromPromise, setup } from 'xstate';

import { CharacterId, DifficultyId } from './content';
import { PlayerSave, SaveGame } from './save';
import { LEVELS } from './levels';
import type { Session } from './session';
import { Tally, newPlayer } from './world';

interface FlowContext {
  // The running game view, once its canvas is on the page.
  session: Session | null;
  // The last game that reached the save store, or null when there is none.
  saved: SaveGame | null;
  level: number;
  carried: PlayerSave;
  restore: SaveGame | null;
  notice: string;
  kills: number;
  seconds: number;
  difficulty: DifficultyId;
  // The report of the level just left.
  tally: Tally | null;
}

type FlowEvent =
  | { type: 'MOUNT'; session: Session }
  | { type: 'UNMOUNT' }
  | { type: 'DIFFICULTY'; difficulty: DifficultyId }
  | { type: 'NEW'; character: CharacterId }
  | { type: 'CONTINUE' }
  | { type: 'BEGIN' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'PACK' }
  | { type: 'MAP' }
  | { type: 'BENCH' }
  | { type: 'DIED' }
  | { type: 'EXIT'; save: SaveGame; tally: Tally }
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
  guards: {
    hasSave: ({ context }) => context.saved !== null,
    lastLevel: ({ context }) => context.level === LEVELS.length - 1
  }
}).createMachine({
  id: 'flow',
  type: 'parallel',
  context: {
    session: null,
    saved: null,
    level: 0,
    carried: newPlayer(),
    restore: null,
    notice: '',
    kills: 0,
    seconds: 0,
    difficulty: 'normal',
    tally: null
  },
  on: {
    MOUNT: { actions: assign({ session: ({ event }) => event.session }) },
    UNMOUNT: { actions: assign({ session: null }) }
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
            DIFFICULTY: {
              actions: assign({ difficulty: ({ event }) => event.difficulty })
            },
            NEW: {
              target: 'briefing',
              actions: assign(({ context, event }) => ({
                level: 0,
                carried: newPlayer(event.character, context.difficulty),
                restore: null,
                notice: ''
              }))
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
          initial: 'active',
          states: {
            active: {
              on: { PAUSE: 'paused', PACK: 'pack', MAP: 'map', BENCH: 'bench' }
            },
            bench: { on: { RESUME: 'active', PAUSE: 'active' } },
            paused: { on: { RESUME: 'active', PAUSE: 'active' } },
            pack: { on: { RESUME: 'active', PACK: 'active', PAUSE: 'active' } },
            map: { on: { RESUME: 'active', MAP: 'active', PAUSE: 'active' } }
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
                  seconds: event.save.seconds,
                  tally: event.tally
                }))
              },
              {
                target: 'complete',
                actions: assign(({ event }) => ({
                  carried: event.save.player,
                  kills: event.save.kills,
                  seconds: event.save.seconds,
                  tally: event.tally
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
