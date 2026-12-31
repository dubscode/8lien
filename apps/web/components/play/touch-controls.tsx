'use client';

import { PointerEvent, ReactNode } from 'react';

import { Session } from '@8lien/game';
import { useHud } from './hud';

const padClass =
  'pointer-events-auto relative size-32 touch-none rounded-full border-2 border-white/40 bg-black/40';

const buttonClass =
  'pointer-events-auto flex min-h-11 min-w-11 touch-none items-center justify-center border-2 border-white/40 bg-black/60 px-3 text-[10px] text-white active:bg-white/25';

// A round pad that reports where the thumb is, from -1 to 1 on each axis, and 0 when released.
function Pad({
  label,
  onMove,
  children
}: {
  label: string;
  onMove: (x: number, y: number) => void;
  children: ReactNode;
}) {
  const track = (event: PointerEvent<HTMLDivElement>) => {
    if (event.buttons === 0 && event.pointerType === 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    const clamp = (value: number) => Math.max(-1, Math.min(1, value));
    onMove(
      clamp(((event.clientX - box.left) / box.width - 0.5) * 2.4),
      clamp(((event.clientY - box.top) / box.height - 0.5) * 2.4)
    );
  };
  const release = () => onMove(0, 0);

  return (
    <div
      role='group'
      aria-label={label}
      className={padClass}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        track(event);
      }}
      onPointerMove={track}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span className='absolute inset-0 flex items-center justify-center text-[9px] text-white/60'>
        {children}
      </span>
    </div>
  );
}

export function TouchControls({
  session,
  onPack,
  onMap,
  onPause
}: {
  session: Session;
  onPack: () => void;
  onMap: () => void;
  onPause: () => void;
}) {
  const hud = useHud(session);
  const fire = (firing: boolean) => () => session.steer({ fire: firing });
  const jump = (jumping: boolean) => () => session.steer({ jump: jumping });

  return (
    <div className='font-pixel pointer-events-none absolute inset-0 hidden pointer-coarse:block'>
      <div className='absolute top-3 right-3 flex gap-2'>
        <button type='button' className={buttonClass} onClick={onPack}>
          Pack
        </button>
        <button type='button' className={buttonClass} onClick={onMap}>
          Map
        </button>
        <button type='button' className={buttonClass} onClick={onPause}>
          Pause
        </button>
      </div>

      <div className='absolute bottom-32 left-4'>
        <Pad
          label='Move'
          onMove={(x, y) => session.steer({ strafe: x, forward: -y })}
        >
          Move
        </Pad>
      </div>

      <div className='absolute right-4 bottom-32 flex items-end gap-3'>
        <div className='flex flex-col gap-3'>
          {hud?.atTerminal && (
            <button
              type='button'
              className={buttonClass}
              onClick={() => session.pressUse()}
            >
              Bench
            </button>
          )}
          <button
            type='button'
            className={buttonClass}
            onPointerDown={jump(true)}
            onPointerUp={jump(false)}
            onPointerCancel={jump(false)}
            onPointerLeave={jump(false)}
          >
            Jump
          </button>
          <button
            type='button'
            aria-pressed={hud?.crouched ?? false}
            className={`${buttonClass} ${hud?.crouched ? 'border-sky-300 bg-sky-300/25' : ''}`}
            onClick={() => session.steer({ crouch: !session.crouching() })}
          >
            Crouch
          </button>
          <button
            type='button'
            className={`${buttonClass} size-16 rounded-full border-red-400/80`}
            onPointerDown={fire(true)}
            onPointerUp={fire(false)}
            onPointerCancel={fire(false)}
            onPointerLeave={fire(false)}
          >
            Fire
          </button>
        </div>
        <Pad label='Turn' onMove={(x) => session.steer({ turn: x })}>
          Turn
        </Pad>
      </div>
    </div>
  );
}
