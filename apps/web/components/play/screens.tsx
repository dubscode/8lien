'use client';

import {
  ACTIONS,
  ACTION_IDS,
  AMMO_NAMES,
  ARMOR,
  AmmoId,
  CAST,
  CharacterId,
  DIFFICULTIES,
  DIFFICULTY_IDS,
  Hud,
  ITEM_HELP,
  ITEM_NAMES,
  LEVELS,
  LOOT_SLOTS,
  Loot,
  PACK_SLOTS,
  RARITIES,
  STATS,
  STAT_IDS,
  STAT_MAX,
  Session,
  TIER_COSTS,
  TRAITS,
  Tally,
  WEAPONS,
  WeaponId,
  actionFor,
  bonusText,
  flowMachine,
  keyNames,
  keysMachine,
  lootName,
  slotOf,
  tierName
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

// Flickering lamps and muzzle flashes, for players whom flashing light can harm.
function Lights({
  keyState,
  sendKeys
}: {
  keyState: KeyState;
  sendKeys: SendKeys;
}) {
  const { flicker } = keyState.context;
  return (
    <button
      type='button'
      role='switch'
      aria-checked={flicker}
      className={`${buttonClass} flex items-center justify-between gap-3`}
      onClick={() => sendKeys({ type: 'FLICKER' })}
    >
      <span className='flex flex-col gap-1'>
        Flickering lights
        <span className={noteClass}>
          Faulty lamps, alarm pulses and muzzle flashes. Turn off if flashing
          light is a risk for you.
        </span>
      </span>
      <span className='text-teal-300'>{flicker ? 'On' : 'Off'}</span>
    </button>
  );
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
          : 'Choose a control to give it another key. Esc pauses, 1 to 6 pick a weapon, the mouse turns and fires.'}
      </p>
      <div className='grid gap-2 sm:grid-cols-2'>
        {ACTION_IDS.map((action) => (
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

const headClass = 'text-[10px] text-white/70';
const noteClass = 'text-[9px] leading-4 text-white/60';
const chosenClass = 'border-teal-300 bg-teal-300/15';

const tierOf = (hud: Hud, weapon: WeaponId) => hud.tiers[weapon] ?? 0;

// The level, the scrap and the three stats a level-up point can go to.
function Sheet({ hud, session }: { hud: Hud; session: Session }) {
  return (
    <section aria-label='Character' className='flex flex-col gap-2'>
      <h3 className={headClass}>
        {CAST[hud.character]}, level {hud.rank}
      </h3>
      <Copy>
        {TRAITS[hud.character]}{' '}
        {hud.xp.span
          ? `${hud.xp.into} of ${hud.xp.span} experience to the next level.`
          : 'No level is left to reach.'}{' '}
        Scrap: {hud.scrap}. {DIFFICULTIES[hud.difficulty].name}.
      </Copy>
      <p aria-live='polite' className='text-[9px] leading-5 text-teal-300'>
        {hud.points > 0
          ? `Points to spend: ${hud.points}`
          : 'Each new level gives one point to spend here.'}
      </p>
      <div className='grid gap-2 sm:grid-cols-3'>
        {STAT_IDS.map((stat) => (
          <button
            key={stat}
            type='button'
            aria-label={`${STATS[stat].name}, ${hud.stats[stat]} of ${STAT_MAX}. ${STATS[stat].help}`}
            onClick={() => session.spendPoint(stat)}
            className={`${buttonClass} flex flex-col gap-1`}
          >
            <span>
              {STATS[stat].name} {hud.stats[stat]}/{STAT_MAX}
            </span>
            <span className={noteClass}>{STATS[stat].help}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

const inUse = (hud: Hud, loot: Loot) =>
  loot.kind in ARMOR
    ? hud.armor
      ? `Replaces the ${ARMOR[hud.armor.id].name} you wear.`
      : 'You wear no armor.'
    : hud.fitted[loot.kind]
      ? `In use: ${bonusText(hud.fitted[loot.kind].bonus)}.`
      : hud.weapons.includes(loot.kind as WeaponId)
        ? 'In use: the plain one.'
        : 'You do not carry this weapon yet.';

// Found weapons and armor: fit one to use it, or break it down for scrap.
function Finds({ hud, session }: { hud: Hud; session: Session }) {
  const art = gameArt();
  return (
    <section aria-label='Loot' className='flex flex-col gap-2'>
      <h3 className={headClass}>
        Loot {hud.loot.length} of {LOOT_SLOTS}
      </h3>
      {hud.loot.length === 0 && (
        <Copy>Nothing found yet. Aliens and crates drop it.</Copy>
      )}
      <ul className='flex flex-col gap-2'>
        {hud.loot.map((loot, index) => (
          <li
            key={index}
            className='flex flex-wrap items-center gap-3 border-2 border-white/20 p-2'
          >
            <Image
              src={art.items[loot.kind]}
              alt=''
              width={64}
              height={64}
              unoptimized
              className='pixel-art size-8'
            />
            <span className='flex min-w-40 flex-1 flex-col gap-1 text-xs'>
              <span style={{ color: RARITIES[loot.rarity].color }}>
                {lootName(loot)}
              </span>
              <span className={noteClass}>
                {bonusText(loot.bonus)}. {inUse(hud, loot)}
              </span>
            </span>
            <span className='flex gap-2'>
              <button
                type='button'
                className={buttonClass}
                onClick={() => session.fitLoot(index)}
              >
                {loot.kind in ARMOR ? 'Wear' : 'Fit'}
              </button>
              <button
                type='button'
                className={buttonClass}
                onClick={() => session.scrapLoot(index)}
              >
                Scrap +{RARITIES[loot.rarity].scrap}
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// The workbench of a save terminal: scrap buys weapon tiers and mends armor.
function Bench({ session, send }: { session: Session; send: Send }) {
  const hud = useHud(session);
  if (!hud) return null;
  const mend = hud.armor
    ? Math.ceil((hud.armor.max - hud.armor.durability) / 2)
    : 0;
  return (
    <Panel title='Workbench' wide>
      <Copy>The game is saved. Scrap: {hud.scrap}.</Copy>
      <div className='grid gap-2 sm:grid-cols-2'>
        {hud.weapons.map((weapon) => {
          const tier = tierOf(hud, weapon);
          const done = tier >= TIER_COSTS.length;
          return (
            <button
              key={weapon}
              type='button'
              onClick={() => session.upgradeWeapon(weapon)}
              className={`${buttonClass} flex flex-col gap-1`}
            >
              <span>
                {WEAPONS[weapon].name}, tier {tier} of {TIER_COSTS.length}
              </span>
              <span className={noteClass}>
                {done
                  ? 'Nothing more to fit.'
                  : `${tierName(weapon, tier)}: ${TIER_COSTS[tier]} scrap`}
              </span>
            </button>
          );
        })}
        {hud.armor && (
          <button
            type='button'
            onClick={() => session.repairArmor()}
            className={`${buttonClass} flex flex-col gap-1`}
          >
            <span>
              {ARMOR[hud.armor.id].name}: {hud.armor.durability} of{' '}
              {hud.armor.max}
            </span>
            <span className={noteClass}>
              {mend > 0 ? `Mend it: ${mend} scrap` : 'Needs no repair.'}
            </span>
          </button>
        )}
      </div>
      <p
        aria-live='polite'
        className='min-h-5 text-[9px] leading-5 text-teal-300'
      >
        {hud.message}
      </p>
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

function Report({ tally }: { tally: Tally }) {
  return (
    <ul className='flex flex-col gap-1 text-[10px] leading-5 text-white/80 sm:text-xs sm:leading-6'>
      <li>
        Aliens killed: {tally.killed} of {tally.aliens}
      </li>
      <li>
        Hidden rooms: {tally.secrets} of {tally.hidden}
      </li>
      <li>Time so far: {time(tally.seconds)}</li>
      <li>
        Level {tally.level}, {tally.xp} experience
      </li>
    </ul>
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
    const weapon = hud.weapons.find((id) => WEAPONS[id].slot === slotOf(code));
    if (weapon) session.pickWeapon(weapon);
    else {
      const action = actionFor(keys, code);
      if (action === 'medkit' || action === 'stim') session.quickUse(action);
    }
  };

  return (
    <Panel title='Pack' wide onKey={onKey}>
      <p className='border-2 border-white/20 p-2 text-[9px] leading-5 text-white/80 pointer-coarse:hidden'>
        Arrow keys move. Enter chooses. 1 to 6 take a weapon in hand.{' '}
        {keyNames(keys, 'pack')} or Esc goes back. Your keys are at the bottom.
      </p>
      <Sheet hud={hud} session={session} />

      <section aria-label='Weapons' className='flex flex-col gap-2'>
        <h3 className={headClass}>Weapons</h3>
        <div className='grid gap-2 sm:grid-cols-2'>
          {hud.weapons.map((weapon) => {
            const fitted = hud.fitted[weapon];
            return (
              <button
                key={weapon}
                type='button'
                aria-pressed={weapon === hud.weapon}
                onClick={() => session.pickWeapon(weapon)}
                className={`${buttonClass} flex items-center gap-3 ${weapon === hud.weapon ? chosenClass : ''}`}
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
                  <span className={noteClass}>
                    {ITEM_HELP[weapon]}
                    {weapon === hud.weapon ? ' In hand.' : ''} Tier{' '}
                    {tierOf(hud, weapon)}.
                  </span>
                  {fitted && (
                    <span
                      className='text-[9px] leading-4'
                      style={{ color: RARITIES[fitted.rarity].color }}
                    >
                      {RARITIES[fitted.rarity].name}: {bonusText(fitted.bonus)}
                    </span>
                  )}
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

      <Finds hud={hud} session={session} />

      <Lights keyState={keyState} sendKeys={sendKeys} />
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

    context.fillStyle = '#f06adf';
    for (const key of map.keys) {
      context.fillRect(
        Math.floor(key.x) * size + 3,
        Math.floor(key.z) * size + 3,
        size - 6,
        size - 6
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
        aria-label='The parts of this level you have seen. You are the white dot, doors are amber, the lift is green, keycards are pink.'
      />
      <Copy>
        White is you. Amber is a door. Green is the lift.
        {session.map()?.keys.length ? ' Pink is a keycard.' : ''}
      </Copy>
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
      <Panel title='8lien' wide>
        <Copy>
          Welcome back, {playerName}. The station is quiet. It should not be.
        </Copy>
        {context.notice && <Copy>{context.notice}</Copy>}
        {context.saved &&
          action(`Continue: ${LEVELS[context.saved.level].name}`, {
            type: 'CONTINUE'
          })}
        <Lights keyState={keyState} sendKeys={sendKeys} />
        <Copy>How hard a new game is:</Copy>
        <div
          role='group'
          aria-label='Difficulty'
          className='grid grid-cols-3 gap-2'
        >
          {DIFFICULTY_IDS.map((difficulty) => (
            <button
              key={difficulty}
              type='button'
              aria-pressed={difficulty === context.difficulty}
              className={`${buttonClass} text-center ${difficulty === context.difficulty ? chosenClass : ''}`}
              onClick={() => send({ type: 'DIFFICULTY', difficulty })}
            >
              {DIFFICULTIES[difficulty].name}
            </button>
          ))}
        </div>
        <Copy>
          {context.saved
            ? 'Start a new game as (this replaces your save):'
            : 'Start a new game as:'}
        </Copy>
        <div className='grid grid-cols-2 gap-2'>
          {CHARACTERS.map((character) => (
            <button
              key={character}
              type='button'
              className={`${buttonClass} flex items-center gap-3`}
              onClick={() => send({ type: 'NEW', character })}
            >
              <Image
                src={portraits[character]}
                alt=''
                width={64}
                height={64}
                className='pixel-art size-12 shrink-0'
              />
              <span className='flex flex-col gap-1'>
                {CAST[character]}
                <span className={noteClass}>{TRAITS[character]}</span>
              </span>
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
          Turn with the mouse and click to fire. 1 to 6 or the mouse wheel pick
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

  if (session && state.matches({ screen: { playing: 'bench' } })) {
    return <Bench session={session} send={send} />;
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
        {context.tally && <Report tally={context.tally} />}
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
        {context.tally && <Report tally={context.tally} />}
        {action('Back to the title', { type: 'QUIT' })}
        {leave}
      </Panel>
    );
  }

  return null;
}
