'use server';

import { eq, sql } from 'drizzle-orm';

import { auth } from '@8lien/auth';
import { db } from '@8lien/db';
import { headers } from 'next/headers';
import { players } from '@8lien/db/schema';
import { z } from 'zod';

// Browser ids are UUIDs and account ids are not, so a browser id can never name an account's row.
const BrowserId = z.uuid();

const ScoreSchema = z.object({
  playerId: BrowserId,
  gamesPlayed: z.number().int().min(0),
  gamesSurvived: z.number().int().min(0)
});

function generateSciFiName() {
  const prefixes = [
    'Zorp',
    'Blarg',
    'Quix',
    'Flob',
    'Glip',
    'Zax',
    'Vex',
    'Nyx',
    'Krang',
    'Zorp'
  ];
  const suffixes = [
    'oid',
    'ax',
    'on',
    'ium',
    'ator',
    'tron',
    'bot',
    'zoid',
    'nar',
    'gle'
  ];
  const titles = [
    'Captain',
    'Admiral',
    'Commander',
    'Ensign',
    'Doctor',
    'Professor',
    'Overlord',
    'Technician',
    'Janitor',
    'Cook'
  ];

  const getRandomElement = (array: string[]) =>
    array[Math.floor(Math.random() * array.length)];

  return `${getRandomElement(titles)} ${getRandomElement(prefixes)}${getRandomElement(suffixes)}`;
}

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id;
}

async function findPlayer(playerId: string) {
  const [player] = await db
    .select()
    .from(players)
    .where(eq(players.playerId, playerId));

  return player ?? null;
}

export async function getPlayer(browserId: string) {
  const browserPlayer = () => findPlayer(BrowserId.parse(browserId));
  const userId = await getUserId();
  if (!userId) return browserPlayer();

  return (await findPlayer(userId)) ?? browserPlayer();
}

export async function updateScore(input: z.infer<typeof ScoreSchema>) {
  const score = ScoreSchema.parse(input);
  const playerId = (await getUserId()) ?? score.playerId;

  await db
    .insert(players)
    .values({ ...score, playerId, name: generateSciFiName() })
    .onConflictDoUpdate({
      target: players.playerId,
      set: {
        gamesPlayed: score.gamesPlayed,
        gamesSurvived: score.gamesSurvived,
        name: sql`coalesce(${players.name}, excluded.name)`
      }
    });
}
