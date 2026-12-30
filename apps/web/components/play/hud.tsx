'use client';

import {
  ARMOR,
  CAST,
  CharacterId,
  ITEM_NAMES,
  Session,
  WEAPONS,
  interfaceArt
} from '@8lien/game';
import { sprites } from '@/lib/game';

import Image from 'next/image';
import { useSyncExternalStore } from 'react';

let cachedArt: ReturnType<typeof interfaceArt> | undefined;

// The maze game's cast, with the same pictures.
export const portraits: Record<CharacterId, string> = {
  ripley: sprites.woman,
  hicks: sprites.man,
  bishop: sprites.android,
  alien: sprites.xenomorph
};

export const gameArt = () => (cachedArt ??= interfaceArt());

export function useHud(session: Session) {
  return useSyncExternalStore(session.subscribe, session.hud, () => null);
}

function Meter({
  label,
  value,
  max,
  tone
}: {
  label: string;
  value: number;
  max: number;
  tone: string;
}) {
  return (
    <div className='flex items-center gap-2'>
      <span className='w-16 text-[9px] text-white/70'>{label}</span>
      <div
        className='h-3 w-24 border-2 border-white/40 bg-black sm:w-32'
        role='meter'
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
      >
        <div
          className={`h-full ${tone}`}
          style={{
            width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`
          }}
        />
      </div>
      <span className='w-8 text-right text-[10px] tabular-nums'>{value}</span>
    </div>
  );
}

export function Hud({ session, notice }: { session: Session; notice: string }) {
  const hud = useHud(session);
  if (!hud) return null;
  const art = gameArt();
  const keys = hud.pack.filter((item) => item.startsWith('key-'));

  return (
    <div className='font-pixel pointer-events-none absolute inset-0 text-white'>
      {hud.hurt && (
        <div className='absolute inset-0 shadow-[inset_0_0_120px_40px_rgba(216,65,60,0.55)]' />
      )}

      <div className='absolute top-1/2 left-1/2 size-1 -translate-x-1/2 -translate-y-1/2 bg-white/80' />

      <Image
        src={art.views[hud.weapon][hud.firing ? 1 : 0]}
        alt=''
        width={288}
        height={288}
        unoptimized
        className='pixel-art absolute bottom-0 left-1/2 h-[42vh] w-auto -translate-x-1/2'
      />

      <div className='absolute top-3 left-3 flex items-center gap-2 text-[9px] text-white/70'>
        <Image
          src={portraits[hud.character]}
          alt=''
          width={32}
          height={32}
          className='pixel-art size-8 border-2 border-white/40'
        />
        <p className='leading-4'>
          {CAST[hud.character]}
          <br />
          {hud.level}
        </p>
      </div>

      {hud.boss && (
        <div className='absolute top-8 left-1/2 w-[min(80vw,28rem)] -translate-x-1/2 text-center'>
          <p className='mb-1 text-[10px] text-amber-300'>{hud.boss.name}</p>
          <div
            className='h-3 border-2 border-amber-300/70 bg-black'
            role='meter'
            aria-label={`${hud.boss.name} health`}
            aria-valuemin={0}
            aria-valuemax={hud.boss.max}
            aria-valuenow={hud.boss.health}
          >
            <div
              className='h-full bg-red-500'
              style={{ width: `${(hud.boss.health / hud.boss.max) * 100}%` }}
            />
          </div>
        </div>
      )}

      <p
        className='absolute top-[22%] left-1/2 w-full -translate-x-1/2 px-4 text-center text-[10px] leading-5 text-teal-200 sm:text-xs'
        aria-live='polite'
      >
        {hud.message || notice}
        {!hud.message && !notice && hud.atTerminal && 'Press E to save'}
      </p>

      <div className='absolute bottom-3 left-3 flex flex-col gap-1.5 bg-black/60 p-2'>
        <Meter
          label='Health'
          value={hud.health}
          max={100}
          tone={hud.health > 30 ? 'bg-green-500' : 'bg-red-500'}
        />
        {hud.armor && (
          <Meter
            label='Armor'
            value={hud.armor.durability}
            max={ARMOR[hud.armor.id].durability}
            tone='bg-sky-400'
          />
        )}
        {(keys.length > 0 || hud.stim) && (
          <div className='flex items-center gap-1'>
            {keys.map((key) => (
              <Image
                key={key}
                src={art.items[key]}
                alt={ITEM_NAMES[key]}
                width={64}
                height={64}
                unoptimized
                className='pixel-art size-6'
              />
            ))}
            {hud.stim && <span className='text-[9px] text-lime-300'>Stim</span>}
          </div>
        )}
      </div>

      <div className='absolute right-3 bottom-3 bg-black/60 p-2 text-right'>
        <p className='text-[9px] text-white/70'>{WEAPONS[hud.weapon].name}</p>
        <p className='mt-1 text-lg tabular-nums'>
          {hud.loaded ? hud.loaded.count : '--'}
        </p>
        {hud.loaded && (
          <p className='text-[9px] text-white/70'>{hud.loaded.name}</p>
        )}
      </div>
    </div>
  );
}
