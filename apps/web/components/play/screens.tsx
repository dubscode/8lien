'use client';

import {
  ACTIONS,
  AMMO_NAMES,
  ARMOR,
  Action,
  AmmoId,
  CAST,
  CharacterId,
  ITEM_HELP,
  ITEM_NAMES,
  LEVELS,
  PACK_SLOTS,
  Session,
  WEAPONS,
  actionFor,
  flowMachine,
  keyNames,
  keysMachine
} from '@8lien/game';
import { KeyboardEvent, ReactNode, useEffect, useRef } from 'react';
import { gameArt, useHud } from './hud';
import { portraits } from '@/lib/portraits';

import Image from 'next/image';
import Link from 'next/link';
import { SnapshotFrom } from 'xstate';

type Flow = SnapshotFrom<typeof flowMachine>;
type Send = (event: Parameters<Flow['can']>[0]) => void;
type KeyState = SnapshotFrom<typeof keysMachine>;
type SendKeys = (event: Parameters<KeyState['can']>[0]) => void;

const CHARACTERS = Object.keys(CAST) as CharacterId[];

const buttonClass =
  'border-2 border-primary/60 bg-black px-4 py-3 text-left text-xs text-white transition-colors hover:border-primary hover:bg-primary/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50';

const NEXT_KEYS = ['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD'];
const BACK_KEYS = ['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA'];

function Panel({
  title,
  children,
  wide,
  onKey
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
  onKey?: (code: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // The arrow keys and W A S D walk through the choices, so a screen never needs the mouse.
  const walk = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = NEXT_KEYS.includes(event.code)
      ? 1
      : BACK_KEYS.includes(event.code)
        ? -1
        : 0;
    if (step === 0) return onKey?.(event.code);
    const choices = [
      ...event.currentTarget.querySelectorAll<HTMLElement>('button, a')
    ];
    const at = choices.indexOf(document.activeElement as HTMLElement);
    choices[(at + step + choices.length) % choices.length]?.focus();
    event.preventDefault();
  };

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button, a')?.focus();
  }, []);

  return (
    <div className='font-pixel absolute inset-0 flex items-center justify-center overflow-y-auto bg-black/80 p-4 text-white'>
      <div
        ref={ref}
        role='dialog'
        aria-label={title}
        onKeyDown={walk}
        className={`flex w-full flex-col gap-4 border-2 border-white/30 bg-black p-5 ${wide ? 'max-w-2xl' : 'max-w-md'}`}
      >
        <h2 className='text-base leading-7 text-teal-300 sm:text-lg'>
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

const Copy = ({ children }: { children: ReactNode }) => (
  <p className='text-[10px] leading-5 text-white/80 sm:text-xs sm:leading-6'>
    {children}
  </p>
);

function time(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

// The player's keys. Choosing one waits for the next key press and gives the action that key.
function Keys({
  keyState,
  sendKeys
}: {
  keyState: KeyState;
  sendKeys: SendKeys;
}) {
  const { keys, action: waiting } = keyState.context;
  return (
    <section
      aria-label='Keys'
      className='flex flex-col gap-2 pointer-coarse:hidden'
    >
      <h3 className='text-[10px] text-white/70'>Keys</h3>
      <p aria-live='polite' className='text-[9px] leading-5 text-white/80'>
        {waiting
          ? `Press the new key for ${ACTIONS[waiting]}. Esc keeps the old one.`
          : 'Choose a control to give it another key. Esc pauses, 1 to 5 pick a weapon, the mouse turns and fires.'}
      </p>
      <div className='grid gap-2 sm:grid-cols-2'>
        {(Object.keys(ACTIONS) as Action[]).map((action) => (
          <button
            key={action}
            type='button'
            onClick={() => sendKeys({ type: 'REBIND', action })}
            className={`${buttonClass} flex items-center justify-between gap-3 py-2 ${action === waiting ? 'border-teal-300 bg-teal-300/15' : ''}`}
          >
            <span>{ACTIONS[action]}</span>
            <span className='text-right text-[9px] text-teal-300'>
              {action === waiting ? 'Press a key' : keyNames(keys, action)}
            </span>
          </button>
        ))}
      </div>
      <button
        type='button'
        className={buttonClass}
        onClick={() => sendKeys({ type: 'RESET' })}
      >
        Reset the keys
      </button>
    </section>
  );
}

function Pack({
  session,
  send,
  keyState,
  sendKeys
}: {
  session: Session;
  send: Send;
  keyState: KeyState;
  sendKeys: SendKeys;
}) {
  const hud = useHud(session);
  if (!hud) return null;
  const { keys } = keyState.context;
  const art = gameArt();
  const carried = hud.pack.filter((item) => !item.startsWith('key-')).length;

  const onKey = (code: string) => {
    const slot = /^Digit[1-5]$/.test(code) ? Number(code.slice(5)) : 0;
    const weapon = hud.weapons.find((id) => WEAPONS[id].slot === slot);
    if (weapon) session.pickWeapon(weapon);
    else {
      const action = actionFor(keys, code);
      if (action === 'medkit' || action === 'stim') session.quickUse(action);
    }
  };

  return (
    <Panel title='Pack' wide onKey={onKey}>
      <p className='border-2 border-white/20 p-2 text-[9px] leading-5 text-white/80 pointer-coarse:hidden'>
        Arrow keys move. Enter chooses. 1 to 5 take a weapon in hand.{' '}
        {keyNames(keys, 'pack')} or Esc goes back. Your keys are at the bottom.
      </p>
      <section aria-label='Weapons' className='flex flex-col gap-2'>
        <h3 className='text-[10px] text-white/70'>Weapons</h3>
        <div className='grid gap-2 sm:grid-cols-2'>
          {hud.weapons.map((weapon) => {
            const ammo = WEAPONS[weapon].ammo;
            return (
              <button
                key={weapon}
                type='button'
                aria-pressed={weapon === hud.weapon}
                onClick={() => session.pickWeapon(weapon)}
                className={`${buttonClass} flex items-center gap-3 ${weapon === hud.weapon ? 'border-teal-300 bg-teal-300/15' : ''}`}
              >
                <Image
                  src={art.items[weapon]}
                  alt=''
                  width={64}
                  height={64}
                  unoptimized
                  className='pixel-art size-8'
                />
                <span className='flex flex-col gap-1'>
                  <span>
                    {WEAPONS[weapon].slot}. {WEAPONS[weapon].name}
                  </span>
                  <span className='text-[9px] text-white/60'>
                    {ITEM_HELP[weapon]}
                    {weapon === hud.weapon ? ' In hand.' : ''}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <p className='text-[9px] leading-5 text-white/70'>
          {(Object.keys(AMMO_NAMES) as AmmoId[])
            .map((ammo) => `${AMMO_NAMES[ammo]} ${hud.ammo[ammo]}`)
            .join('   ')}
        </p>
      </section>

      <section aria-label='Armor' className='flex flex-col gap-2'>
        <h3 className='text-[10px] text-white/60'>Armor</h3>
        <Copy>
          {hud.armor
            ? `${ARMOR[hud.armor.id].name}: ${hud.armor.durability} of ${hud.armor.max} left.`
            : 'None worn. Every hit lands in full.'}
        </Copy>
      </section>

      <section aria-label='Carried items' className='flex flex-col gap-2'>
        <h3 className='text-[10px] text-white/60'>
          Carried {carried} of {PACK_SLOTS}
        </h3>
        {hud.pack.length === 0 && <Copy>Nothing yet. Search the rooms.</Copy>}
        <ul className='flex flex-col gap-2'>
          {hud.pack.map((item, index) => {
            const key = item.startsWith('key-');
            const armor = item in ARMOR;
            return (
              <li
                key={`${item}-${index}`}
                className='flex flex-wrap items-center gap-3 border-2 border-white/20 p-2'
              >
                <Image
                  src={art.items[item]}
                  alt=''
                  width={64}
                  height={64}
                  unoptimized
                  className='pixel-art size-8'
                />
                <span className='flex min-w-40 flex-1 flex-col gap-1 text-xs'>
                  {ITEM_NAMES[item]}
                  <span className='text-[9px] leading-4 text-white/60'>
                    {key ? 'Opens the matching doors.' : ITEM_HELP[item]}
                  </span>
                </span>
                {!key && (
                  <span className='flex gap-2'>
                    <button
                      type='button'
                      className={buttonClass}
                      onClick={() => session.useItem(index)}
                    >
                      {armor ? 'Wear' : 'Use'}
                    </button>
                    <button
                      type='button'
                      className={buttonClass}
                      onClick={() => session.dropItem(index)}
                    >
                      Drop
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {hud.message && <Copy>{hud.message}</Copy>}
      </section>

      <Keys keyState={keyState} sendKeys={sendKeys} />

      <button
        type='button'
        className={buttonClass}
        onClick={() => send({ type: 'RESUME' })}
      >
        Back to the game
      </button>
    </Panel>
  );
}

function MapScreen({ session, send }: { session: Session; send: Send }) {
  const draw = (canvas: HTMLCanvasElement | null) => {
    const map = session.map();
    const context = canvas?.getContext('2d');
    if (!canvas || !context || !map) return;
    const size = 12;
    canvas.width = map.width * size;
    canvas.height = map.depth * size;
    context.fillStyle = '#05060a';
    context.fillRect(0, 0, canvas.width, canvas.height);

    for (let id = 0; id < map.seen.length; id++) {
      if (!map.seen[id]) continue;
      const x = (id % map.width) * size;
      const y = Math.floor(id / map.width) * size;
      context.fillStyle = map.walls[id]
        ? '#4a5a6e'
        : map.doors.includes(id)
          ? '#e3a72f'
          : '#1b2430';
      context.fillRect(x, y, size, size);
    }

    const exit = Math.floor(map.exit.z) * map.width + Math.floor(map.exit.x);
    if (map.seen[exit]) {
      context.fillStyle = '#4fc26b';
      context.fillRect(
        Math.floor(map.exit.x) * size + 2,
        Math.floor(map.exit.z) * size + 2,
        size - 4,
        size - 4
      );
    }

    const { x, z, yaw } = map.player;
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(x * size, z * size, 4, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#ffffff';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x * size, z * size);
    context.lineTo(
      (x + Math.sin(yaw) * 1.2) * size,
      (z - Math.cos(yaw) * 1.2) * size
    );
    context.stroke();
  };

  return (
    <Panel title='Map' wide>
      <canvas
        ref={draw}
        className='pixel-art w-full border-2 border-white/20'
        role='img'
        aria-label='The parts of this level you have seen. You are the white dot, doors are amber, the lift is green.'
      />
      <Copy>White is you. Amber is a door. Green is the lift.</Copy>
      <button
        type='button'
        className={buttonClass}
        onClick={() => send({ type: 'RESUME' })}
      >
        Back to the game
      </button>
    </Panel>
  );
}

export function Screens({
  state,
  send,
  session,
  playerName,
  keyState,
  sendKeys
}: {
  state: Flow;
  send: Send;
  session: Session | null;
  playerName: string;
  keyState: KeyState;
  sendKeys: SendKeys;
}) {
  const { context } = state;
  const { keys } = keyState.context;
  const level = LEVELS[context.level];
  const action = (label: string, event: Parameters<Send>[0]) => (
    <button type='button' className={buttonClass} onClick={() => send(event)}>
      {label}
    </button>
  );
  const leave = (
    <Link href='/' className={buttonClass}>
      Leave the station
    </Link>
  );

  if (state.matches({ screen: 'boot' })) {
    return (
      <Panel title='8lien'>
        <Copy>Reading your saved game...</Copy>
      </Panel>
    );
  }

  if (state.matches({ screen: 'title' })) {
    return (
      <Panel title='8lien'>
        <Copy>
          Welcome back, {playerName}. The station is quiet. It should not be.
        </Copy>
        {context.notice && <Copy>{context.notice}</Copy>}
        {context.saved &&
          action(`Continue: ${LEVELS[context.saved.level].name}`, {
            type: 'CONTINUE'
          })}
        <Copy>
          {context.saved
            ? 'Start a new game as (this replaces your save):'
            : 'Start a new game as:'}
        </Copy>
        <div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
          {CHARACTERS.map((character) => (
            <button
              key={character}
              type='button'
              className={`${buttonClass} flex flex-col items-center gap-2 text-center`}
              onClick={() => send({ type: 'NEW', character })}
            >
              <Image
                src={portraits[character]}
                alt=''
                width={64}
                height={64}
                className='pixel-art size-16'
              />
              {CAST[character]}
            </button>
          ))}
        </div>
        {leave}
      </Panel>
    );
  }

  if (state.matches({ screen: 'briefing' })) {
    return (
      <Panel title={`Deck ${context.level + 1}: ${level.name}`}>
        <Copy>{level.intro}</Copy>
        {action('Go in', { type: 'BEGIN' })}
      </Panel>
    );
  }

  if (state.matches({ screen: { playing: 'paused' } })) {
    return (
      <Panel title='Paused'>
        <Copy>
          Turn with the mouse and click to fire. 1 to 5 or the mouse wheel pick
          a weapon. Jump: {keyNames(keys, 'jump')}. Crouch: hold{' '}
          {keyNames(keys, 'crouch')}. Jump onto crates and low ledges. Every
          other key is listed in the pack ({keyNames(keys, 'pack')}), and you
          can change it there.
        </Copy>
        {action('Back to the game', { type: 'RESUME' })}
        {action('Quit to the title', { type: 'QUIT' })}
      </Panel>
    );
  }

  if (session && state.matches({ screen: { playing: 'pack' } })) {
    return (
      <Pack
        session={session}
        send={send}
        keyState={keyState}
        sendKeys={sendKeys}
      />
    );
  }

  if (session && state.matches({ screen: { playing: 'map' } })) {
    return <MapScreen session={session} send={send} />;
  }

  if (state.matches({ screen: 'dead' })) {
    return (
      <Panel title='Game over'>
        <Copy>You have been caught and turned into a chestburster!</Copy>
        <Copy>
          {context.saved
            ? `Your last save is on ${LEVELS[context.saved.level].name}.`
            : 'You have no saved game.'}
        </Copy>
        {context.saved && action('Load the last save', { type: 'CONTINUE' })}
        {action('Quit to the title', { type: 'QUIT' })}
      </Panel>
    );
  }

  if (state.matches({ screen: 'complete' })) {
    return (
      <Panel title={`${level.name} cleared`}>
        <Copy>
          Aliens killed so far: {context.kills}. Time: {time(context.seconds)}.
        </Copy>
        {action('Ride the lift down', { type: 'NEXT' })}
      </Panel>
    );
  }

  if (state.matches({ screen: 'ending' })) {
    return (
      <Panel title='You escaped'>
        <Copy>
          You have successfully blasted the alien through the airlock! You
          killed {context.kills} of them in {time(context.seconds)}.
        </Copy>
        {action('Back to the title', { type: 'QUIT' })}
        {leave}
      </Panel>
    );
  }

  return null;
}
