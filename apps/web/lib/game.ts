import { CellType, Difficulty, Sprites } from '@/lib/types';
import { Effect, Random } from 'effect';

import airlock from '@/assets/airlock.webp';
import android from '@/assets/droid.png';
import astronaut from '@/assets/astronaut.png';
import chestburster from '@/assets/chestburster.png';
import facehugger from '@/assets/facehugger.png';
import man from '@/assets/marine2.webp';
import mostly from '@/assets/mostly.png';
import woman from '@/assets/woman.png';
import xeno from '@/assets/xenomorph.png';

export const GRID_SIZE = 20;
export const CELL_SIZE = 40;

export const sprites: Sprites = {
  airlock: airlock.src,
  android: android.src,
  chestburster: chestburster.src,
  facehugger: facehugger.src,
  man: man.src,
  mostly: mostly.src,
  spacesuit: astronaut.src,
  woman: woman.src,
  xenomorph: xeno.src
};

const NEIGHBORS = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0]
];

const SETTINGS: Record<
  Difficulty,
  { deadEndChance: number; pathWidenChance: number }
> = {
  easy: { deadEndChance: 0.1, pathWidenChance: 0.3 },
  medium: { deadEndChance: 0.3, pathWidenChance: 0.1 },
  hard: { deadEndChance: 0.5, pathWidenChance: 0.0 }
};

const isInBounds = (size: number, x: number, y: number) =>
  x > 0 && x < size - 1 && y > 0 && y < size - 1;

const carvePath: (
  maze: CellType[][],
  x: number,
  y: number
) => Effect.Effect<void> = Effect.fnUntraced(function* (maze, x, y) {
  maze[y][x] = 'empty';

  const directions = yield* Random.shuffle(
    NEIGHBORS.map(([dx, dy]) => [dx * 2, dy * 2])
  );

  for (const [dx, dy] of directions) {
    const nx = x + dx;
    const ny = y + dy;

    if (isInBounds(maze.length, nx, ny) && maze[ny][nx] === 'wall') {
      maze[y + dy / 2][x + dx / 2] = 'empty'; // Clear the wall in between
      maze[ny][nx] = 'empty';
      yield* carvePath(maze, nx, ny);
    }
  }
});

const carveMaze = Effect.fnUntraced(function* (
  size: number,
  difficulty: Difficulty
) {
  const { deadEndChance, pathWidenChance } = SETTINGS[difficulty];
  const maze: CellType[][] = Array(size)
    .fill(null)
    .map(() => Array(size).fill('wall'));

  yield* carvePath(maze, 1, 1);

  // Add dead ends for complexity
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      if (maze[y][x] === 'empty' && (yield* Random.next) < deadEndChance) {
        const open = NEIGHBORS.find(
          ([dx, dy]) =>
            isInBounds(size, x + dx, y + dy) && maze[y + dy][x + dx] === 'wall'
        );
        if (open) maze[y + open[1]][x + open[0]] = 'empty';
      }
    }
  }

  // Widen paths for easier difficulties
  if (difficulty === 'easy') {
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        if (maze[y][x] === 'empty' && (yield* Random.next) < pathWidenChance) {
          for (const [dx, dy] of NEIGHBORS) {
            if (
              isInBounds(size, x + dx, y + dy) &&
              maze[y + dy][x + dx] === 'wall'
            ) {
              maze[y + dy][x + dx] = 'empty';
            }
          }
        }
      }
    }
  }

  maze[size - 2][size - 2] = 'airlock';
  return maze;
});

function isSolvable(maze: CellType[][]) {
  const size = maze.length;
  const queue: [number, number][] = [[1, 1]];
  const visited = maze.map((row) => row.map(() => false));
  visited[1][1] = true;

  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === size - 2 && y === size - 2) return true;

    for (const [dx, dy] of NEIGHBORS) {
      const nx = x + dx;
      const ny = y + dy;
      if (
        isInBounds(size, nx, ny) &&
        !visited[ny][nx] &&
        maze[ny][nx] !== 'wall'
      ) {
        visited[ny][nx] = true;
        queue.push([nx, ny]);
      }
    }
  }
  return false;
}

// Carves mazes until one has a way from the start to the airlock.
export const generateMaze = Effect.fn('generateMaze')(function* (
  size: number,
  difficulty: Difficulty
) {
  let maze = yield* carveMaze(size, difficulty);
  while (!isSolvable(maze)) maze = yield* carveMaze(size, difficulty);
  return maze;
});
