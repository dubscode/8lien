'use client';

import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp
} from 'lucide-react';
import { GRID_SIZE, sprites } from '@/lib/game';
import { Score, getDifficulty, mazeMachine } from '@/lib/maze-machine';
import { getPlayer, updateScore } from '@/lib/players';
import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';

import { Account } from './account';
import { ArcadeButton } from './arcade-button';
import { Button } from '../ui/button';
import { CharacterSelect } from './character-select';
import { GameOver } from './game-over';
import { GameWon } from './game-won';
import Image from 'next/image';
import { Scoreboard } from '@/components/game/scoreboard';
import { fromPromise } from 'xstate';
import { useMachine } from '@xstate/react';

function getPlayerId() {
  let playerId = localStorage.getItem('alienGamePlayerId');
  if (!playerId) {
    playerId = crypto.randomUUID();
    localStorage.setItem('alienGamePlayerId', playerId);
  }
  return playerId;
}

const browserMazeMachine = mazeMachine.provide({
  actors: {
    loadScore: fromPromise<Score | null>(() => getPlayer(getPlayerId()))
  },
  actions: {
    saveScore: (_, score) => {
      updateScore({ playerId: getPlayerId(), ...score });
    }
  }
});

function subscribeToResize(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

function getCellSize() {
  const containerWidth = window.innerWidth - 32; // 32px for padding
  const containerHeight = window.innerHeight - 275; // Reserve space for title and instructions
  return Math.floor(Math.min(containerWidth, containerHeight) / GRID_SIZE);
}

export function GameBoard() {
  const [state, send] = useMachine(browserMazeMachine);
  const { maze, npcs, played, playerPosition, playerType, survived } =
    state.context;
  const gameOver = state.matches('lost');
  const gameWon = state.matches('won');
  const cellSize = useSyncExternalStore(
    subscribeToResize,
    getCellSize,
    () => 40
  );

  const difficulty = getDifficulty(played, survived);

  const handleResetScores = () => {
    if (confirm('Are you sure you want to reset the scores?')) {
      send({ type: 'RESET_SCORES' });
    }
  };

  const movePlayer = (dx: number, dy: number) => send({ type: 'MOVE', dx, dy });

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
              setPlayerType={(playerType) =>
                send({ type: 'SELECT_CHARACTER', playerType })
              }
            />
          </div>
        )}
        {gameOver ? (
          <GameOver initializeGame={() => send({ type: 'RESTART' })} />
        ) : gameWon ? (
          <GameWon initializeGame={() => send({ type: 'RESTART' })} />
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
