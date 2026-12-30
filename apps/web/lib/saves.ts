'use server';

import { Effect, Schema } from 'effect';
import { SaveGame, decodeSave } from '@8lien/game/save';

import { Database } from '@8lien/db';
import { eq } from 'drizzle-orm';
import { currentUser } from '@/lib/session';
import { runtime } from '@/lib/runtime';
import { saves } from '@8lien/db/schema';

class SignedOut extends Schema.TaggedError<SignedOut>()('SignedOut', {}) {}

const account = Effect.gen(function* () {
  const user = yield* currentUser;
  if (!user) return yield* new SignedOut();
  return user.id;
});

const load = Effect.gen(function* () {
  const userId = yield* account;
  const database = yield* Database;
  const [row] = yield* database.query((db) =>
    db.select().from(saves).where(eq(saves.userId, userId))
  );
  return row ? yield* decodeSave(row.data) : null;
});

const write = Effect.fn('writeSave')(function* (input: unknown) {
  const data = yield* decodeSave(input);
  const userId = yield* account;
  const database = yield* Database;
  yield* database.query((db) =>
    db
      .insert(saves)
      .values({ userId, data })
      .onConflictDoUpdate({
        target: saves.userId,
        set: { data, updatedAt: new Date() }
      })
  );
});

const clear = Effect.gen(function* () {
  const userId = yield* account;
  const database = yield* Database;
  yield* database.query((db) =>
    db.delete(saves).where(eq(saves.userId, userId))
  );
});

export async function loadSave(): Promise<SaveGame | null> {
  return runtime.runPromise(load);
}

export async function writeSave(save: SaveGame) {
  return runtime.runPromise(write(save));
}

export async function clearSave() {
  return runtime.runPromise(clear);
}
