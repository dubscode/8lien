import {
  CellType,
  CharacterType,
  Difficulty,
  NPC,
  Position
} from '@/lib/types';
import { GRID_SIZE, generateMaze } from '@/lib/game';
import { Effect, Random } from 'effect';
import { assign, fromCallback, fromPromise, setup } from 'xstate';

import { initialMaze } from '@/components/game/initial-maze';

export interface Score {
  gamesPlayed: number;
  gamesSurvived: number;
}

interface MazeContext {
  maze: CellType[][];
  playerPosition: Position;
  playerType: CharacterType;
  npcs: NPC[];
  played: number;
  survived: number;
}

type MazeEvent =
  | { type: 'MOVE'; dx: number; dy: number }
  | { type: 'TICK' }
  | { type: 'RESTART' }
  | { type: 'RESET_SCORES' }
  | { type: 'SELECT_CHARACTER'; playerType: CharacterType };

const NPC_SPEED: Record<Difficulty, number> = {
  easy: 1000,
  medium: 700,
  hard: 500
};

const START: Position = { x: 1, y: 1 };

export function getDifficulty(played: number, survived: number): Difficulty {
  const survivalRate = played < 1 ? 0 : survived / played;

  if (survivalRate < 0.33) return 'easy';
  else if (survivalRate < 0.66) return 'medium';
  else return 'hard';
}

function isCaught(position: Position, npcs: NPC[]) {
  return npcs.some(
    (npc) => npc.position.x === position.x && npc.position.y === position.y
  );
}

const newGame = Effect.fn('newGame')(function* (difficulty: Difficulty) {
  const maze = yield* generateMaze(GRID_SIZE, difficulty);

  const free = yield* Random.shuffle(
    maze.flatMap((row, y) =>
      row.flatMap((cell, x) =>
        cell === 'empty' && (x !== START.x || y !== START.y) ? [{ x, y }] : []
      )
    )
  );

  const npcCount = difficulty === 'easy' ? 1 : difficulty === 'medium' ? 2 : 3;

  const npcs = ['facehugger', 'xenomorph', 'chestburster', 'android']
    .slice(0, npcCount)
    .map((type, id) => ({ id, position: free[id], type }))
    .filter((npc) => npc.position) as NPC[];

  return {
    maze,
    npcs,
    playerPosition: START,
    playerType: 'woman' as CharacterType
  };
});

function stepPlayer({ maze, playerPosition }: MazeContext, event: MazeEvent) {
  if (event.type !== 'MOVE') return playerPosition;

  const position = {
    x: Math.max(0, Math.min(GRID_SIZE - 1, playerPosition.x + event.dx)),
    y: Math.max(0, Math.min(GRID_SIZE - 1, playerPosition.y + event.dy))
  };
  return maze[position.y][position.x] === 'wall' ? playerPosition : position;
}

const stepNpcs = ({ maze, npcs }: MazeContext) =>
  Effect.forEach(
    npcs,
    Effect.fnUntraced(function* (npc) {
      const validMoves = [
        { x: 0, y: -1 },
        { x: 0, y: 1 },
        { x: -1, y: 0 },
        { x: 1, y: 0 }
      ].filter((dir) => {
        const x = npc.position.x + dir.x;
        const y = npc.position.y + dir.y;
        return (
          x >= 0 &&
          x < GRID_SIZE &&
          y >= 0 &&
          y < GRID_SIZE &&
          maze[y][x] !== 'wall'
        );
      });
      if (validMoves.length === 0) return npc;

      const [move] = yield* Random.shuffle(validMoves);
      return {
        ...npc,
        position: { x: npc.position.x + move.x, y: npc.position.y + move.y }
      };
    })
  );

export const mazeMachine = setup({
  types: {
    context: {} as MazeContext,
    events: {} as MazeEvent
  },
  actors: {
    loadScore: fromPromise<Score | null>(async () => null),
    npcClock: fromCallback<MazeEvent, Difficulty>(({ sendBack, input }) => {
      const interval = setInterval(
        () => sendBack({ type: 'TICK' }),
        NPC_SPEED[input]
      );
      return () => clearInterval(interval);
    })
  },
  actions: {
    saveScore: (_, score: Score) => void score,
    startGame: assign(({ context }) =>
      Effect.runSync(newGame(getDifficulty(context.played, context.survived)))
    ),
    movePlayer: assign({
      playerPosition: ({ context, event }) => stepPlayer(context, event)
    }),
    moveNpcs: assign({
      npcs: ({ context }) => Effect.runSync(stepNpcs(context))
    })
  },
  guards: {
    atAirlock: ({ context: { maze, playerPosition } }) =>
      maze[playerPosition.y][playerPosition.x] === 'airlock',
    caught: ({ context }) => isCaught(context.playerPosition, context.npcs),
    hardened: ({ context }) =>
      getDifficulty(context.played, context.survived) !== 'easy'
  }
}).createMachine({
  id: 'maze',
  context: {
    maze: initialMaze,
    playerPosition: START,
    playerType: 'woman',
    npcs: [],
    played: 0,
    survived: 0
  },
  initial: 'loading',
  on: {
    RESET_SCORES: [
      {
        guard: 'hardened',
        target: '.playing',
        reenter: true,
        actions: [
          assign({ played: 0, survived: 0 }),
          {
            type: 'saveScore',
            params: { gamesPlayed: 0, gamesSurvived: 0 }
          },
          'startGame'
        ]
      },
      {
        actions: [
          assign({ played: 0, survived: 0 }),
          {
            type: 'saveScore',
            params: { gamesPlayed: 0, gamesSurvived: 0 }
          }
        ]
      }
    ]
  },
  states: {
    loading: {
      invoke: {
        src: 'loadScore',
        onDone: {
          target: 'playing',
          actions: [
            assign(({ event }) => ({
              played: event.output?.gamesPlayed ?? 0,
              survived: event.output?.gamesSurvived ?? 0
            })),
            'startGame'
          ]
        },
        onError: { target: 'playing', actions: 'startGame' }
      }
    },
    playing: {
      invoke: {
        src: 'npcClock',
        input: ({ context }) => getDifficulty(context.played, context.survived)
      },
      on: {
        MOVE: { actions: 'movePlayer' },
        TICK: { actions: 'moveNpcs' },
        SELECT_CHARACTER: {
          actions: assign({ playerType: ({ event }) => event.playerType })
        }
      },
      always: [
        { guard: 'atAirlock', target: 'won' },
        { guard: 'caught', target: 'lost' }
      ]
    },
    won: {
      entry: [
        assign(({ context }) => ({
          played: context.played + 1,
          survived: context.survived + 1
        })),
        {
          type: 'saveScore',
          params: ({ context }) => ({
            gamesPlayed: context.played,
            gamesSurvived: context.survived
          })
        }
      ],
      on: {
        RESTART: { target: 'playing', actions: 'startGame' }
      }
    },
    lost: {
      entry: [
        assign(({ context }) => ({
          playerType: 'chestburster' as CharacterType,
          played: context.played + 1
        })),
        {
          type: 'saveScore',
          params: ({ context }) => ({
            gamesPlayed: context.played,
            gamesSurvived: context.survived
          })
        }
      ],
      on: {
        RESTART: { target: 'playing', actions: 'startGame' }
      }
    }
  }
});
