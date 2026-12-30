import { CAST, CharacterId, ENEMIES, EnemyId, LEVELS } from '@8lien/game';

import Image from 'next/image';
import Link from 'next/link';
import { enemySprites } from '@/lib/enemy-sprites';
import { portraits } from '@/lib/portraits';
import { sprites } from '@/lib/game';

// Each enemy's share of the corridor's width, smallest to largest.
const HORDE: readonly (readonly [EnemyId, string])[] = [
  ['facehugger', 'w-[12%]'],
  ['chestburster', 'w-[13%]'],
  ['xenomorph', 'w-[17%]'],
  ['android', 'w-[16%]'],
  ['alpha', 'w-[20%]'],
  ['queen', 'w-[22%]']
];

const linkClass =
  'border-2 px-5 py-4 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white';

export default function Home() {
  return (
    <div className='font-pixel w-full bg-black text-white selection:bg-teal-300 selection:text-black'>
      <section className='mx-auto max-w-5xl px-5 pt-10 sm:px-8 sm:pt-16'>
        <h1 className='text-5xl text-teal-300 sm:text-7xl'>8lien</h1>
        <p className='mt-6 max-w-xl text-xs leading-7 text-white/85 sm:text-sm sm:leading-8'>
          The station went dark. Something is still walking the decks. Pick a
          survivor, find the airlock, and try not to become a chestburster.
        </p>

        <div className='mt-8 flex flex-col gap-4 sm:flex-row'>
          <Link
            href='/play'
            className={`${linkClass} border-teal-300 bg-teal-300 text-black hover:bg-teal-200`}
          >
            Play 8lien in 3D
          </Link>
          <Link
            href='/maze'
            className={`${linkClass} border-primary/70 hover:border-primary hover:bg-primary/25`}
          >
            Play the 8-bit maze
          </Link>
        </div>

        <ul
          aria-label='Enemies'
          className='mt-14 flex items-end justify-between border-b-4 border-white/25 sm:mt-20'
        >
          {HORDE.map(([kind, width], index) => (
            <li key={kind} className={width}>
              <div
                role='img'
                aria-label={ENEMIES[kind].name}
                className='pixel-art walk aspect-square w-full'
                style={{
                  backgroundImage: `url(${enemySprites[kind]})`,
                  animationDelay: `${index * -170}ms`
                }}
              />
            </li>
          ))}
        </ul>
      </section>

      <section className='mx-auto grid max-w-5xl gap-x-12 gap-y-10 px-5 py-20 sm:px-8 md:grid-cols-[3fr_2fr]'>
        <div>
          <h2 className='text-lg leading-8 text-teal-300 sm:text-xl'>
            The maze, in first person
          </h2>
          <p className='mt-5 max-w-xl text-xs leading-7 text-white/85'>
            Same station, same cast, one more dimension. Five decks to search, a
            pack to fill, weapons and armor to keep working, and a boss between
            you and the lift on deck 3. The Queen waits at the bottom. Sign in
            and your run is saved, so you can leave and come back to the same
            deck.
          </p>
          <ol className='mt-6 flex flex-col gap-3 text-xs text-white/85'>
            {LEVELS.map((level, index) => (
              <li key={level.name} className='flex gap-4'>
                <span className='text-amber-300 tabular-nums'>
                  Deck {index + 1}
                </span>
                {level.name}
              </li>
            ))}
          </ol>
        </div>

        <div>
          <h2 className='text-lg leading-8 text-teal-300 sm:text-xl'>
            Who goes in
          </h2>
          <ul className='mt-5 grid grid-cols-2 gap-4'>
            {(Object.keys(CAST) as CharacterId[]).map((character) => (
              <li
                key={character}
                className='flex items-center gap-3 text-xs text-white/85'
              >
                <Image
                  src={portraits[character]}
                  alt=''
                  width={56}
                  height={56}
                  className='pixel-art size-14 border-2 border-white/30'
                />
                {CAST[character]}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className='border-t-2 border-white/15'>
        <div className='mx-auto flex max-w-5xl flex-col items-start gap-8 px-5 py-16 sm:flex-row sm:items-center sm:px-8'>
          <Image
            src={sprites.airlock}
            alt=''
            width={144}
            height={144}
            className='pixel-art size-36 border-2 border-white/30'
          />
          <div>
            <h2 className='text-lg leading-8 text-teal-300 sm:text-xl'>
              Where it started
            </h2>
            <p className='mt-4 max-w-xl text-xs leading-7 text-white/85'>
              The original 8-bit maze is still here. One screen, one airlock,
              and facehuggers that do not care how your day is going. No sign-in
              needed.
            </p>
            <Link
              href='/maze'
              className='mt-5 inline-block text-xs text-white underline decoration-teal-300 decoration-2 underline-offset-8 hover:text-teal-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white'
            >
              Play the maze
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
