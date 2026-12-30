'use client';

import {
  CellType,
  CharacterType,
  Difficulty,
  NPC,
  Position
} from '@/lib/types';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp
} from 'lucide-react';
import { GRID_SIZE, generateMaze, sprites } from '@/lib/game';
import {
  useEffect,
  useEffectEvent,
  useState,
  useSyncExternalStore
} from 'react';

import { Account } from './account';
import { ArcadeButton } from './arcade-button';
import { Button } from '../ui/button';
import { CharacterSelect } from './character-select';
import { GameOver } from './game-over';
import { GameWon } from './game-won';
import Image from 'next/image';
import { Scoreboard } from '@/components/game/scoreboard';
import { getPlayer, updateScore } from '@/lib/players';
import { initialMaze } from '@/components/game/initial-maze';

function getPlayerId() {
  let playerId = localStorage.getItem('alienGamePlayerId');
  if (!playerId) {
    playerId = crypto.randomUUID();
    localStorage.setItem('alienGamePlayerId', playerId);
  }
  return playerId;
}

function getDifficulty(played: number, survived: number): Difficulty {
  const survivalRate = played < 1 ? 0 : survived / played;

  if (survivalRate < 0.33) return 'easy';
  else if (survivalRate < 0.66) return 'medium';
  else return 'hard';
}

const NPC_SPEED: Record<Difficulty, number> = {
  easy: 1000,
  medium: 700,
  hard: 500
};

function subscribeToResize(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

function getCellSize() {
  const containerWidth = window.innerWidth - 32; // 32px for padding
  const containerHeight = window.innerHeight - 275; // Reserve space for title and instructions
  return Math.floor(Math.min(containerWidth, containerHeight) / GRID_SIZE);
}

function isCaught(position: Position, npcs: NPC[]) {
  return npcs.some(
    (npc) => npc.position.x === position.x && npc.position.y === position.y
  );
}

export function GameBoard() {
  const [playerPosition, setPlayerPosition] = useState<Position>({
    x: 1,
    y: 1
  });
  const [playerType, setPlayerType] = useState<CharacterType>('woman');
  const [maze, setMaze] = useState<CellType[][]>(initialMaze);
  const [npcs, setNpcs] = useState<NPC[]>([]);
  const [played, setPlayed] = useState(0);
  const [survived, setSurvived] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [gameWon, setGameWon] = useState(false);
  const cellSize = useSyncExternalStore(
    subscribeToResize,
    getCellSize,
    () => 40
  );

  const difficulty = getDifficulty(played, survived);

  const initializeGame = (difficulty: Difficulty) => {
    const newMaze = generateMaze(GRID_SIZE, difficulty);
    setMaze(newMaze);
    setPlayerPosition({ x: 1, y: 1 });
    setPlayerType('woman');

    const validPositions = newMaze
      .flatMap((row, y) =>
        row.map((cell, x) =>
          cell === 'empty' && (x !== 1 || y !== 1) ? { x, y } : null
        )
      )
      .filter(Boolean);

    const npcCount =
      difficulty === 'easy' ? 1 : difficulty === 'medium' ? 2 : 3;

    const newNpcs = ['facehugger', 'xenomorph', 'chestburster', 'android']
      .slice(0, npcCount)
      .map((type, id) => ({
        id,
        position: validPositions.splice(
          Math.floor(Math.random() * validPositions.length),
          1
        )[0],
        type
      }))
      .filter((npc) => npc.position);

    setNpcs(newNpcs as NPC[]);
    setGameOver(false);
    setGameWon(false);
  };

  const saveScore = (gamesPlayed: number, gamesSurvived: number) => {
    setPlayed(gamesPlayed);
    setSurvived(gamesSurvived);
    updateScore({ playerId: getPlayerId(), gamesPlayed, gamesSurvived });
  };

  const handleGameOver = () => {
    setPlayerType('chestburster');
    setGameOver(true);
    saveScore(played + 1, survived);
  };

  const handleGameWon = () => {
    setGameWon(true);
    saveScore(played + 1, survived + 1);
  };

  const handleResetScores = () => {
    if (confirm('Are you sure you want to reset the scores?')) {
      saveScore(0, 0);
      if (difficulty !== 'easy') initializeGame('easy');
    }
  };

  const movePlayer = (dx: number, dy: number) => {
    if (gameOver || gameWon) return;

    const position = {
      x: Math.max(0, Math.min(GRID_SIZE - 1, playerPosition.x + dx)),
      y: Math.max(0, Math.min(GRID_SIZE - 1, playerPosition.y + dy))
    };
    const cell = maze[position.y][position.x];
    if (cell === 'wall') return;

    setPlayerPosition(position);
    if (cell === 'airlock') handleGameWon();
    else if (isCaught(position, npcs)) handleGameOver();
  };

  const startFirstGame = useEffectEvent(
    (player: { gamesPlayed: number; gamesSurvived: number } | null) => {
      const gamesPlayed = player?.gamesPlayed ?? 0;
      const gamesSurvived = player?.gamesSurvived ?? 0;
      setPlayed(gamesPlayed);
      setSurvived(gamesSurvived);
      initializeGame(getDifficulty(gamesPlayed, gamesSurvived));
    }
  );

  useEffect(() => {
    getPlayer(getPlayerId())
      .catch(() => null)
      .then(startFirstGame);
  }, []);

  const moveNpcs = useEffectEvent(() => {
    if (gameOver || gameWon) return;

    const movedNpcs = npcs.map((npc) => {
      const validMoves = [
        { x: 0, y: -1 },
        { x: 0, y: 1 },
        { x: -1, y: 0 },
        { x: 1, y: 0 }
      ].filter((dir) => {
        const newX = npc.position.x + dir.x;
        const newY = npc.position.y + dir.y;
        return (
          newX >= 0 &&
          newX < GRID_SIZE &&
          newY >= 0 &&
          newY < GRID_SIZE &&
          maze[newY][newX] !== 'wall'
        );
      });
      if (validMoves.length === 0) return npc;

      const move = validMoves[Math.floor(Math.random() * validMoves.length)];
      return {
        ...npc,
        position: { x: npc.position.x + move.x, y: npc.position.y + move.y }
      };
    });

    setNpcs(movedNpcs);
    if (isCaught(playerPosition, movedNpcs)) handleGameOver();
  });

  useEffect(() => {
    const npcMoveInterval = setInterval(moveNpcs, NPC_SPEED[difficulty]);
    return () => clearInterval(npcMoveInterval);
  }, [difficulty]);

  const handleKeyPress = useEffectEvent((e: KeyboardEvent) => {
    switch (e.key) {
      case 'ArrowUp':
        return movePlayer(0, -1);
      case 'ArrowDown':
        return movePlayer(0, 1);
      case 'ArrowLeft':
        return movePlayer(-1, 0);
      case 'ArrowRight':
        return movePlayer(1, 0);
    }
  });

  useEffect(() => {
    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, []);

  return (
    <div className='flex h-screen w-full flex-col items-center justify-between bg-black p-4 text-white'>
      <h1 className='font-pixel mb-4 text-2xl font-bold sm:text-3xl md:text-4xl'>
        Alien: 8-bit Escape
      </h1>

      <div className='flex w-full items-center justify-center gap-2'>
        <Scoreboard
          cellSize={cellSize}
          difficulty={difficulty}
          gamesPlayed={played}
          gamesSurvived={survived}
        />
        <ArcadeButton
          className='size-10'
          text='R'
          onClick={() => handleResetScores()}
        />
      </div>
      <Account />
      <div className='flex max-h-full w-full max-w-full flex-1 items-center justify-center overflow-auto'>
        {!gameOver && !gameWon && (
          <div className='mt-1'>
            <CharacterSelect
              playerType={playerType}
              setPlayerType={setPlayerType}
            />
          </div>
        )}
        {gameOver ? (
          <GameOver initializeGame={() => initializeGame(difficulty)} />
        ) : gameWon ? (
          <GameWon initializeGame={() => initializeGame(difficulty)} />
        ) : (
          <div
            className='grid border-4 border-gray-700 bg-gray-900 p-2'
            style={{
              gridTemplateColumns: `repeat(${GRID_SIZE}, ${cellSize}px)`,
              gridTemplateRows: `repeat(${GRID_SIZE}, ${cellSize}px)`
            }}
          >
            {maze.map((row, y) =>
              row.map((cell, x) => {
                const isPlayer =
                  x === playerPosition.x && y === playerPosition.y;
                const npc = npcs.find(
                  (npc) => npc.position.x === x && npc.position.y === y
                );
                const airlock = x === GRID_SIZE - 2 && y === GRID_SIZE - 2;
                return (
                  <div
                    key={`${x}-${y}`}
                    className={`relative ${cell === 'wall' ? 'bg-gray-700' : 'bg-gray-900'} ${isPlayer ? 'bg-gray-800/50' : ''}`}
                  >
                    {isPlayer && (
                      <Image
                        src={sprites[playerType]}
                        alt={playerType}
                        width={cellSize}
                        height={cellSize}
                        className='pixel-art absolute top-0 left-0 h-full w-full object-contain'
                        priority
                      />
                    )}
                    {npc && (
                      <Image
                        src={sprites[npc.type]}
                        alt={npc.type}
                        width={cellSize}
                        height={cellSize}
                        className='pixel-art absolute top-0 left-0 h-full w-full object-contain'
                        priority
                      />
                    )}
                    {airlock && (
                      <Image
                        src={sprites['airlock']}
                        alt={'airlock'}
                        width={cellSize}
                        height={cellSize}
                        className='pixel-art absolute top-0 left-0 h-full w-full object-contain'
                        priority
                      />
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
      {!gameOver && !gameWon && (
        <div className='flex flex-col'>
          <p className='font-pixel text-center text-xs sm:text-sm'>
            Use arrow keys to move.
          </p>
        </div>
      )}
      <div className='fixed bottom-4 left-4 grid grid-cols-3 gap-2 md:hidden'>
        <div></div>
        <Button
          variant='outline'
          size='icon'
          onClick={() => movePlayer(0, -1)}
          aria-label='Move Up'
        >
          <ChevronUp className='h-4 w-4' />
        </Button>
        <div></div>
        <Button
          variant='outline'
          size='icon'
          onClick={() => movePlayer(-1, 0)}
          aria-label='Move Left'
        >
          <ChevronLeft className='h-4 w-4' />
        </Button>
        <Button
          variant='outline'
          size='icon'
          onClick={() => movePlayer(0, 1)}
          aria-label='Move Down'
        >
          <ChevronDown className='h-4 w-4' />
        </Button>
        <Button
          variant='outline'
          size='icon'
          onClick={() => movePlayer(1, 0)}
          aria-label='Move Right'
        >
          <ChevronRight className='h-4 w-4' />
        </Button>
      </div>
    </div>
  );
}
