import {
  SnapshotFrom,
  assign,
  initialTransition,
  setup,
  transition
} from 'xstate';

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

type Tick = { type: 'TICK'; dt: number };

const spend = (left: number, dt: number) => Math.max(0, left - dt);

// The player's body: the flash after a hit, the stim that speeds it up, and the wait between acid burns.
export const playerMachine = setup({
  types: {
    context: {} as { hurt: number; stim: number; burn: number },
    events: {} as
      | Tick
      | { type: 'HIT' }
      | { type: 'STIM'; seconds: number }
      | { type: 'BURN'; seconds: number }
      | { type: 'DIE' }
  },
  actions: {
    tick: assign(({ context, event }) =>
      event.type === 'TICK'
        ? {
            hurt: spend(context.hurt, event.dt),
            stim: spend(context.stim, event.dt),
            burn: spend(context.burn, event.dt)
          }
        : {}
    ),
    flinch: assign({ hurt: 0.35 })
  }
}).createMachine({
  id: 'player',
  context: { hurt: 0, stim: 0, burn: 0 },
  initial: 'steady',
  on: {
    DIE: '.dead',
    STIM: { actions: assign({ stim: ({ event }) => event.seconds }) },
    BURN: { actions: assign({ burn: ({ event }) => event.seconds }) }
  },
  states: {
    steady: {
      on: {
        HIT: { target: 'hurt', actions: 'flinch' },
        TICK: { actions: 'tick' }
      }
    },
    hurt: {
      on: {
        HIT: { actions: 'flinch' },
        TICK: [
          {
            guard: ({ context, event }) => context.hurt <= event.dt,
            target: 'steady',
            actions: 'tick'
          },
          { actions: 'tick' }
        ]
      }
    },
    dead: { type: 'final' }
  }
});

// The weapon in hand: it shows its firing frame for `kick` seconds and can fire again after `wait`.
export const weaponMachine = setup({
  types: {
    context: {} as { wait: number; kick: number },
    events: {} as
      Tick | { type: 'FIRE'; wait: number } | { type: 'EMPTY'; wait: number }
  },
  actions: {
    tick: assign(({ context, event }) =>
      event.type === 'TICK'
        ? {
            wait: spend(context.wait, event.dt),
            kick: spend(context.kick, event.dt)
          }
        : {}
    )
  }
}).createMachine({
  id: 'weapon',
  context: { wait: 0, kick: 0 },
  initial: 'ready',
  states: {
    ready: {
      on: {
        FIRE: {
          target: 'firing',
          actions: assign({ wait: ({ event }) => event.wait, kick: 0.12 })
        },
        EMPTY: {
          target: 'cooling',
          actions: assign({ wait: ({ event }) => event.wait })
        }
      }
    },
    firing: {
      on: {
        TICK: [
          {
            guard: ({ context, event }) => context.wait <= event.dt,
            target: 'ready',
            actions: 'tick'
          },
          {
            guard: ({ context, event }) => context.kick <= event.dt,
            target: 'cooling',
            actions: 'tick'
          },
          { actions: 'tick' }
        ]
      }
    },
    cooling: {
      on: {
        TICK: [
          {
            guard: ({ context, event }) => context.wait <= event.dt,
            target: 'ready',
            actions: 'tick'
          },
          { actions: 'tick' }
        ]
      }
    }
  }
});

const JUMP_SPEED = 4.2;
const GRAVITY = 12;
const DUCK_RATE = 8;

type Stance = { air: number; rise: number; duck: number };
// `lift` is how far the floor under the player rose in this frame, `spring` how much stronger than usual a jump is.
type StanceTick = Tick & {
  jump: boolean;
  crouch: boolean;
  lift: number;
  spring: number;
};

// How the player stands. `air` is the height above the floor, `duck` how far down a crouch is, from 0 to 1.
export const stanceMachine = setup({
  types: { context: {} as Stance, events: {} as StanceTick },
  actions: {
    lower: assign(({ context, event }) => ({
      duck: Math.min(1, context.duck + DUCK_RATE * event.dt)
    })),
    raise: assign(({ context, event }) => ({
      duck: spend(context.duck, DUCK_RATE * event.dt)
    })),
    launch: assign(({ event }) => ({ rise: JUMP_SPEED * event.spring })),
    fly: assign(({ context, event }) => {
      const rise = context.rise - GRAVITY * event.dt;
      return {
        rise,
        air: Math.max(0, context.air - event.lift + rise * event.dt),
        duck: spend(context.duck, DUCK_RATE * event.dt)
      };
    }),
    land: assign({ air: 0, rise: 0 })
  },
  guards: {
    jump: ({ event }) => event.jump,
    crouch: ({ event }) => event.crouch,
    landing: ({ context, event }) =>
      context.air -
        event.lift +
        (context.rise - GRAVITY * event.dt) * event.dt <=
      0
  }
}).createMachine({
  id: 'stance',
  context: { air: 0, rise: 0, duck: 0 },
  initial: 'standing',
  states: {
    standing: {
      on: {
        TICK: [
          { guard: 'jump', target: 'airborne', actions: 'launch' },
          { guard: 'crouch', target: 'crouching', actions: 'lower' },
          { actions: 'raise' }
        ]
      }
    },
    crouching: {
      on: {
        TICK: [
          { guard: 'jump', target: 'airborne', actions: 'launch' },
          { guard: 'crouch', actions: 'lower' },
          { target: 'standing', actions: 'raise' }
        ]
      }
    },
    airborne: {
      on: {
        TICK: [
          { guard: 'landing', target: 'standing', actions: 'land' },
          { actions: 'fly' }
        ]
      }
    }
  }
});

export const shotMachine = setup({
  types: { events: {} as { type: 'HIT' } }
}).createMachine({
  id: 'shot',
  initial: 'flying',
  states: { flying: { on: { HIT: 'spent' } }, spent: { type: 'final' } }
});

export const POOL_SECONDS = 12;
const POOL_SPREAD = 0.5;
const POOL_DRY = 2;

// Acid blood: it spreads as the body falls, burns, then dries up.
export const poolMachine = setup({
  types: { context: {} as { left: number }, events: {} as Tick },
  actions: {
    tick: assign(({ context, event }) => ({
      left: spend(context.left, event.dt)
    }))
  },
  guards: {
    spread: ({ context, event }) =>
      context.left - event.dt <= POOL_SECONDS - POOL_SPREAD,
    drying: ({ context, event }) => context.left - event.dt <= POOL_DRY,
    dry: ({ context, event }) => context.left <= event.dt
  }
}).createMachine({
  id: 'pool',
  context: { left: POOL_SECONDS },
  initial: 'spreading',
  states: {
    spreading: {
      on: {
        TICK: [
          { guard: 'spread', target: 'burning', actions: 'tick' },
          { actions: 'tick' }
        ]
      }
    },
    burning: {
      on: {
        TICK: [
          { guard: 'drying', target: 'drying', actions: 'tick' },
          { actions: 'tick' }
        ]
      }
    },
    drying: {
      on: {
        TICK: [
          { guard: 'dry', target: 'dry', actions: 'tick' },
          { actions: 'tick' }
        ]
      }
    },
    dry: { type: 'final' }
  }
});

// How far a pool has spread, from 0 to 1.
export const poolSize = (pool: PoolSnapshot) =>
  pool.value === 'spreading'
    ? (POOL_SECONDS - pool.context.left) / POOL_SPREAD
    : pool.value === 'drying'
      ? pool.context.left / POOL_DRY
      : pool.value === 'dry'
        ? 0
        : 1;

// How a level ends: through the exit or with the player dead.
export const outcomeMachine = setup({
  types: { events: {} as { type: 'EXIT' } | { type: 'DIE' } }
}).createMachine({
  id: 'outcome',
  initial: 'playing',
  states: {
    playing: { on: { EXIT: 'exited', DIE: 'lost' } },
    exited: { type: 'final' },
    lost: { type: 'final' }
  }
});

export type PlayerSnapshot = SnapshotFrom<typeof playerMachine>;
export type WeaponSnapshot = SnapshotFrom<typeof weaponMachine>;
export type StanceSnapshot = SnapshotFrom<typeof stanceMachine>;
export type ShotSnapshot = SnapshotFrom<typeof shotMachine>;
export type PoolSnapshot = SnapshotFrom<typeof poolMachine>;
export type OutcomeSnapshot = SnapshotFrom<typeof outcomeMachine>;

export const newBody = () => initialTransition(playerMachine)[0];
export const newArm = () => initialTransition(weaponMachine)[0];
export const newStance = () => initialTransition(stanceMachine)[0];
export const newShot = () => initialTransition(shotMachine)[0];
export const newPool = () => initialTransition(poolMachine)[0];
export const newOutcome = () => initialTransition(outcomeMachine)[0];

export const nextBody = (
  snapshot: PlayerSnapshot,
  event: Parameters<typeof playerMachine.transition>[1]
) => transition(playerMachine, snapshot, event)[0];

export const nextArm = (
  snapshot: WeaponSnapshot,
  event: Parameters<typeof weaponMachine.transition>[1]
) => transition(weaponMachine, snapshot, event)[0];

export const nextStance = (
  snapshot: StanceSnapshot,
  event: Omit<StanceTick, 'type'>
) => transition(stanceMachine, snapshot, { type: 'TICK', ...event })[0];

export const nextShot = (snapshot: ShotSnapshot) =>
  transition(shotMachine, snapshot, { type: 'HIT' })[0];

export const nextPool = (snapshot: PoolSnapshot, dt: number) =>
  transition(poolMachine, snapshot, { type: 'TICK', dt })[0];

export const nextOutcome = (snapshot: OutcomeSnapshot, type: 'EXIT' | 'DIE') =>
  transition(outcomeMachine, snapshot, { type })[0];
