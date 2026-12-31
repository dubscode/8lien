'use client';

import {
  ARMOR,
  Bindings,
  CAST,
  ITEM_NAMES,
  Session,
  WEAPONS,
  WeaponId,
  interfaceArt,
  keyName,
  keyNames
} from '@8lien/game';
import { portraits } from '@/lib/portraits';

import Image from 'next/image';
import { useSyncExternalStore } from 'react';

let cachedArt: ReturnType<typeof interfaceArt> | undefined;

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

const WEAPON_SLOTS = (Object.keys(WEAPONS) as WeaponId[]).sort(
  (a, b) => WEAPONS[a].slot - WEAPONS[b].slot
);

const QUICK = ['medkit', 'stim'] as const;

const slotClass =
  'pointer-events-auto relative flex size-11 items-center justify-center border-2 bg-black/70 sm:size-12';

const keyClass = 'absolute top-0.5 left-1 text-[8px] text-white/70';

const countClass = 'absolute right-1 bottom-0.5 text-[8px] tabular-nums';

export function Hud({
  session,
  bindings,
  notice
}: {
  session: Session;
  bindings: Bindings;
  notice: string;
}) {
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

      <div className='absolute top-3 left-3 flex items-center gap-2 text-[9px] text-white/80'>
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

      <p className='absolute top-3 right-3 bg-black/60 px-2 py-1.5 text-[9px] leading-4 text-white/80 max-sm:hidden pointer-coarse:hidden'>
        {keyNames(bindings, 'pack')} Pack &nbsp; {keyNames(bindings, 'map')} Map
        &nbsp; Esc Pause
      </p>

      {hud.boss && (
        <div className='absolute top-32 left-1/2 w-[min(80vw,28rem)] -translate-x-1/2 text-center sm:top-8'>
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
        className='absolute top-[26%] left-1/2 w-full -translate-x-1/2 px-4 text-center text-[10px] leading-5 text-teal-200 sm:top-[22%] sm:text-xs'
        aria-live='polite'
      >
        {hud.message || notice}
        {!hud.message && !notice && hud.atTerminal && 'Press E to save'}
      </p>

      <div className='absolute bottom-3 left-3 flex flex-col gap-1.5 bg-black/60 p-2'>
        {(keys.length > 0 || hud.stim || hud.crouched) && (
          <div className='flex items-center gap-2 text-[9px]'>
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
            {hud.stim && <span className='text-lime-300'>Stim</span>}
            {hud.crouched && <span className='text-sky-300'>Crouched</span>}
          </div>
        )}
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
      </div>

      <div
        role='group'
        aria-label='Weapons'
        className='absolute top-16 left-1/2 flex -translate-x-1/2 gap-1 sm:top-auto sm:bottom-3'
      >
        {WEAPON_SLOTS.map((weapon) => {
          const { ammo, name, slot } = WEAPONS[weapon];
          const owned = hud.weapons.includes(weapon);
          const held = weapon === hud.weapon;
          return (
            <button
              key={weapon}
              type='button'
              tabIndex={-1}
              disabled={!owned}
              aria-pressed={held}
              aria-label={
                owned ? `${name}, key ${slot}` : `Slot ${slot}, empty`
              }
              onClick={() => session.pickWeapon(weapon)}
              className={`${slotClass} ${held ? 'border-teal-300' : owned ? 'border-white/40' : 'border-white/15'}`}
            >
              <span className={keyClass}>{slot}</span>
              {owned && (
                <Image
                  src={art.items[weapon]}
                  alt=''
                  width={64}
                  height={64}
                  unoptimized
                  className='pixel-art size-7'
                />
              )}
              {owned && ammo && (
                <span
                  className={`${countClass} ${hud.ammo[ammo] === 0 ? 'text-red-400' : 'text-white'}`}
                >
                  {hud.ammo[ammo]}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className='absolute right-3 bottom-3 flex flex-col items-end gap-2 bg-black/60 p-2 text-right'>
        <div>
          <p className='text-[9px] text-white/80'>{WEAPONS[hud.weapon].name}</p>
          <p className='mt-1 text-lg tabular-nums'>
            {hud.loaded ? hud.loaded.count : '--'}
          </p>
          {hud.loaded && (
            <p className='text-[9px] text-white/80'>{hud.loaded.name}</p>
          )}
        </div>
        <div role='group' aria-label='Quick use' className='flex gap-1'>
          {QUICK.map((item) => {
            const key = keyNames(bindings, item);
            const count = hud.pack.filter((held) => held === item).length;
            return (
              <button
                key={item}
                type='button'
                tabIndex={-1}
                aria-label={`Use ${ITEM_NAMES[item]}, key ${key}, ${count} carried`}
                onClick={() => session.quickUse(item)}
                className={`${slotClass} ${count > 0 ? 'border-white/40' : 'border-white/15'}`}
              >
                <span className={keyClass}>
                  {bindings[item][0] ? keyName(bindings[item][0]) : ''}
                </span>
                <Image
                  src={art.items[item]}
                  alt=''
                  width={64}
                  height={64}
                  unoptimized
                  className={`pixel-art size-7 ${count > 0 ? '' : 'opacity-30'}`}
                />
                <span
                  className={`${countClass} ${count > 0 ? 'text-white' : 'text-white/60'}`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
