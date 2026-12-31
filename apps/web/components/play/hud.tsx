'use client';

import {
  Bindings,
  CAST,
  Hud as HudView,
  ITEM_NAMES,
  Session,
  WEAPONS,
  WEAPON_IDS,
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

// The motion tracker: the player in the middle looking up the dial, moving aliens as dots.
function Tracker({ blips }: { blips: HudView['tracker'] }) {
  return (
    <svg
      viewBox='-1.05 -1.05 2.1 2.1'
      role='img'
      aria-label={
        blips.length === 0
          ? 'Motion tracker: nothing moving'
          : `Motion tracker: ${blips.length} moving`
      }
      className='absolute top-44 left-3 size-20 sm:top-auto sm:bottom-32 sm:size-24'
    >
      <circle
        r='1'
        className='fill-black/70 stroke-teal-300/70'
        strokeWidth='0.04'
      />
      <circle
        r='0.5'
        className='fill-none stroke-teal-300/30'
        strokeWidth='0.02'
      />
      <path
        d='M0 0L-0.7 -0.7M0 0L0.7 -0.7'
        className='stroke-teal-300/30'
        strokeWidth='0.02'
      />
      {blips.map((blip, index) => (
        <circle
          key={index}
          cx={blip.x}
          cy={-blip.y}
          r='0.08'
          className='fill-teal-200'
        />
      ))}
      <circle r='0.05' className='fill-white' />
    </svg>
  );
}

// Where a hit came from: a red glow on that edge of the view, or on every edge for a hit with no direction.
const HIT_EDGES = {
  front: 'bg-linear-to-b inset-x-0 top-0 h-1/4',
  back: 'bg-linear-to-t inset-x-0 bottom-0 h-1/4',
  left: 'bg-linear-to-r inset-y-0 left-0 w-1/5',
  right: 'bg-linear-to-l inset-y-0 right-0 w-1/5'
};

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
  // The Alien has its claws and nothing else; everyone else has every slot but the claws.
  const slots = WEAPON_IDS.filter(
    (weapon) => (weapon === 'claws') === (hud.character === 'alien')
  );

  return (
    <div className='font-pixel pointer-events-none absolute inset-0 text-white'>
      {hud.hitFrom === 'all' && (
        <div className='absolute inset-0 shadow-[inset_0_0_120px_40px_rgba(216,65,60,0.55)]' />
      )}
      {hud.hitFrom && hud.hitFrom !== 'all' && (
        <div
          className={`absolute from-red-600/70 to-transparent ${HIT_EDGES[hud.hitFrom]}`}
        />
      )}

      <div className='absolute top-1/2 left-1/2 size-1 -translate-x-1/2 -translate-y-1/2 bg-white/80' />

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
        <div className='absolute top-32 left-1/2 w-[min(80vw,28rem)] -translate-x-1/2 text-center lg:top-8'>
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
        {!hud.message &&
          !notice &&
          hud.atTerminal &&
          `${keyNames(bindings, 'use')}: save and open the workbench`}
      </p>

      <Tracker blips={hud.tracker} />

      <div className='absolute bottom-3 left-3 flex flex-col gap-1.5 bg-black/60 p-2'>
        <div className='flex items-center gap-2 text-[9px]'>
          <span className='text-amber-300'>Scrap {hud.scrap}</span>
          {hud.points > 0 && (
            <span className='text-teal-300'>
              {hud.points} to spend
              <span className='pointer-coarse:hidden'>
                {' '}
                ({keyNames(bindings, 'pack')})
              </span>
            </span>
          )}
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
        <Meter
          label='Health'
          value={hud.health}
          max={hud.maxHealth}
          tone={hud.health > 30 ? 'bg-green-500' : 'bg-red-500'}
        />
        {hud.armor && (
          <Meter
            label='Armor'
            value={hud.armor.durability}
            max={hud.armor.max}
            tone='bg-sky-400'
          />
        )}
        <Meter
          label={`Level ${hud.rank}`}
          value={hud.xp.span ? hud.xp.into : 0}
          max={hud.xp.span || 1}
          tone='bg-teal-400'
        />
      </div>

      <div
        role='group'
        aria-label='Weapons'
        className='absolute top-16 left-1/2 flex -translate-x-1/2 gap-1 lg:top-auto lg:bottom-3'
      >
        {slots.map((weapon) => {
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
