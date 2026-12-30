'use server';

import { eq, sql } from 'drizzle-orm';

import { db } from '@/db';
import { players } from '@/db/schema';
import { z } from 'zod';

const ScoreSchema = z.object({
  playerId: z.string().min(1).max(64),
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

export async function getPlayer(playerId: string) {
  const [player] = await db
    .select()
    .from(players)
    .where(eq(players.playerId, playerId));

  return player ?? null;
}

export async function updateScore(input: z.infer<typeof ScoreSchema>) {
  const score = ScoreSchema.parse(input);

  await db
    .insert(players)
    .values({ ...score, name: generateSciFiName() })
    .onConflictDoUpdate({
      target: players.playerId,
      set: {
        gamesPlayed: score.gamesPlayed,
        gamesSurvived: score.gamesSurvived,
        name: sql`coalesce(${players.name}, excluded.name)`
      }
    });
}
