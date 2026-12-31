'use client';

import { Session, actionFor, flowMachine, keysMachine } from '@8lien/game';
import { clearGame, loadGame, saveGame } from '@/lib/save-store';
import { useCallback, useEffect } from 'react';
import { enemySprites } from '@/lib/enemy-sprites';

import { Hud } from './hud';
import { Screens } from './screens';
import { TouchControls } from './touch-controls';
import { fromPromise } from 'xstate';
import { useMachine } from '@xstate/react';

const accountFlow = flowMachine.provide({
  actors: {
    loadSave: fromPromise(loadGame),
    writeSave: fromPromise(({ input }) => saveGame(input)),
    clearSave: fromPromise(clearGame)
  }
});

export function Play({ playerName }: { playerName: string }) {
  const [state, send] = useMachine(accountFlow);
  const { session } = state.context;
  const [keyState, sendKeys] = useMachine(keysMachine);
  const { keys, flicker } = keyState.context;

  const mount = useCallback(
    (canvas: HTMLCanvasElement) => {
      const created = new Session(canvas, enemySprites, (event) => {
        const save = created.save();
        const tally = created.tally();
        if (event.type === 'died') send({ type: 'DIED' });
        else if (!save || !tally) return;
        else if (event.type === 'exit') send({ type: 'EXIT', save, tally });
        else {
          // A terminal saves the game and opens its workbench.
          send({ type: 'SAVE', save });
          send({ type: 'BENCH' });
        }
      });
      send({ type: 'MOUNT', session: created });
      return () => {
        send({ type: 'UNMOUNT' });
        created.dispose();
      };
    },
    [send]
  );

  const playing = state.matches({ screen: 'playing' });
  const active = state.matches({ screen: { playing: 'active' } });
  const bench = state.matches({ screen: { playing: 'bench' } });
  const { level, carried, restore } = state.context;

  // Entering the playing screen starts its level; a level that was not restored is saved at once.
  useEffect(() => {
    if (!session || !playing) return;
    session.start(level, carried, restore);
    const save = session.save();
    if (!restore && save) send({ type: 'SAVE', save, quiet: true });
  }, [session, playing, level, carried, restore, send]);

  useEffect(() => {
    session?.setRunning(active);
  }, [session, active]);

  useEffect(() => {
    session?.setKeys(keys);
  }, [session, keys]);
  useEffect(() => {
    session?.setFlicker(flicker);
  }, [session, flicker]);

  // What was bought at the workbench is saved when the player leaves it.
  useEffect(() => {
    if (!session || !bench) return;
    return () => {
      const save = session.save();
      if (save) send({ type: 'SAVE', save, quiet: true });
    };
  }, [session, bench, send]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const action = actionFor(keys, event.code);
      if (event.code === 'Escape' || (event.code === 'KeyP' && !action)) {
        send({ type: 'PAUSE' });
      } else if (action === 'pack' || (event.code === 'Tab' && active)) {
        event.preventDefault();
        send({ type: 'PACK' });
      } else if (action === 'map') {
        send({ type: 'MAP' });
      }
    };
    // The browser takes Escape to release the mouse, so a lost lock is the pause key.
    const onLock = () => {
      if (!document.pointerLockElement && active) send({ type: 'PAUSE' });
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerlockchange', onLock);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerlockchange', onLock);
    };
  }, [active, keys, send]);

  return (
    <div className='relative h-dvh w-full touch-none overflow-hidden bg-black select-none'>
      <canvas
        ref={mount}
        className='pixel-art absolute inset-0 h-full w-full'
        aria-label='Game view'
      />
      {session && playing && (
        <Hud session={session} bindings={keys} notice={state.context.notice} />
      )}
      {session && active && (
        <TouchControls
          session={session}
          onPack={() => send({ type: 'PACK' })}
          onMap={() => send({ type: 'MAP' })}
          onPause={() => send({ type: 'PAUSE' })}
        />
      )}
      <Screens
        state={state}
        send={send}
        session={session}
        playerName={playerName}
        keyState={keyState}
        sendKeys={sendKeys}
      />
    </div>
  );
}
