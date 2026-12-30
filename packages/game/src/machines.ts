import { SnapshotFrom, initialTransition, setup, transition } from 'xstate';

type EnemyEvent =
  | { type: 'SEE' }
  | { type: 'LOST' }
  | { type: 'IN_REACH' }
  | { type: 'TIMER' }
  | { type: 'HURT' }
  | { type: 'SPECIAL' }
  | { type: 'DIE' };

// The world sends TIMER when an enemy has spent its time in a state, and reads the state to move and strike.
export const enemyMachine = setup({
  types: { events: {} as EnemyEvent }
}).createMachine({
  id: 'enemy',
  initial: 'idle',
  on: { DIE: '.dead' },
  states: {
    idle: { on: { SEE: 'chase', HURT: 'hurt' } },
    chase: {
      on: {
        IN_REACH: 'windup',
        LOST: 'search',
        HURT: 'hurt',
        SPECIAL: 'special'
      }
    },
    search: { on: { SEE: 'chase', TIMER: 'idle', HURT: 'hurt' } },
    windup: { on: { TIMER: 'strike', HURT: 'hurt' } },
    strike: { on: { TIMER: 'recover' } },
    recover: { on: { TIMER: 'chase', HURT: 'hurt' } },
    special: { on: { TIMER: 'unleash' } },
    unleash: { on: { TIMER: 'recover' } },
    hurt: { on: { TIMER: 'chase' } },
    dead: { type: 'final' }
  }
});

type DoorEvent =
  | { type: 'OPEN' }
  | { type: 'UNLOCK' }
  | { type: 'DONE' }
  | { type: 'TIMER' }
  | { type: 'BLOCKED' };

export const doorMachine = setup({
  types: {
    context: {} as { locked: boolean },
    events: {} as DoorEvent,
    input: {} as { locked: boolean }
  }
}).createMachine({
  id: 'door',
  context: ({ input }) => input,
  initial: 'start',
  states: {
    start: {
      always: [
        { guard: ({ context }) => context.locked, target: 'locked' },
        { target: 'closed' }
      ]
    },
    locked: { on: { UNLOCK: 'opening' } },
    closed: { on: { OPEN: 'opening' } },
    opening: { on: { DONE: 'open' } },
    open: { on: { TIMER: 'closing' } },
    closing: { on: { DONE: 'closed', BLOCKED: 'opening', OPEN: 'opening' } }
  }
});

export type EnemySnapshot = SnapshotFrom<typeof enemyMachine>;
export type DoorSnapshot = SnapshotFrom<typeof doorMachine>;
export type EnemyState = EnemySnapshot['value'];
export type DoorState = DoorSnapshot['value'];

export const newEnemy = () => initialTransition(enemyMachine)[0];

export const newDoor = (locked: boolean) =>
  initialTransition(doorMachine, { locked })[0];

export const nextEnemy = (snapshot: EnemySnapshot, type: EnemyEvent['type']) =>
  transition(enemyMachine, snapshot, { type })[0];

export const nextDoor = (snapshot: DoorSnapshot, type: DoorEvent['type']) =>
  transition(doorMachine, snapshot, { type })[0];
