'use server';

import { Effect, Schema } from 'effect';
import { eq, sql } from 'drizzle-orm';

import { Auth } from '@8lien/auth';
import { Database } from '@8lien/db';
import { headers } from 'next/headers';
import { players } from '@8lien/db/schema';
import { runtime } from '@/lib/runtime';

// Browser ids are UUIDs and account ids are not, so a browser id can never name an account's row.
const BrowserId = Schema.String.check(Schema.isUUID());

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

const Score = Schema.Struct({
  playerId: BrowserId,
  gamesPlayed: Count,
  gamesSurvived: Count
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

const userId = Effect.gen(function* () {
  const auth = yield* Auth;
  return yield* auth.userId(yield* Effect.promise(() => headers()));
});

const findPlayer = Effect.fn('findPlayer')(function* (playerId: string) {
  const database = yield* Database;
  const [player] = yield* database.query((db) =>
    db.select().from(players).where(eq(players.playerId, playerId))
  );
  return player ?? null;
});

const getPlayerEffect = Effect.fn('getPlayer')(function* (input: string) {
  const browserId = yield* Schema.decodeUnknownEffect(BrowserId)(input);
  const accountId = yield* userId;
  const accountPlayer = accountId ? yield* findPlayer(accountId) : null;
  return accountPlayer ?? (yield* findPlayer(browserId));
});

const updateScoreEffect = Effect.fn('updateScore')(function* (input: unknown) {
  const score = yield* Schema.decodeUnknownEffect(Score)(input);
  const playerId = (yield* userId) ?? score.playerId;
  const database = yield* Database;

  yield* database.query((db) =>
    db
      .insert(players)
      .values({ ...score, playerId, name: generateSciFiName() })
      .onConflictDoUpdate({
        target: players.playerId,
        set: {
          gamesPlayed: score.gamesPlayed,
          gamesSurvived: score.gamesSurvived,
          name: sql`coalesce(${players.name}, excluded.name)`
        }
      })
  );
});

export async function getPlayer(browserId: string) {
  return runtime.runPromise(getPlayerEffect(browserId));
}

export async function updateScore(input: typeof Score.Type) {
  return runtime.runPromise(updateScoreEffect(input));
}
