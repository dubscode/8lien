import { Effect, Layer, ManagedRuntime } from 'effect';
import { SaveError, SaveGame, SaveStore } from '@8lien/game';
import { clearSave, loadSave, writeSave } from '@/lib/saves';

const call = <A>(action: () => Promise<A>) =>
  Effect.tryPromise({
    try: action,
    catch: () => new SaveError({ reason: 'unavailable' })
  });

// Keeps the game with the signed-in account, through the site's server actions.
const AccountSaves = Layer.succeed(
  SaveStore,
  SaveStore.of({
    load: call(loadSave),
    save: (game) => call(() => writeSave(game)),
    clear: call(clearSave)
  })
);

const runtime = ManagedRuntime.make(AccountSaves);

export const loadGame = () =>
  runtime.runPromise(
    Effect.gen(function* () {
      const store = yield* SaveStore;
      return yield* store.load;
    })
  );

export const saveGame = (game: SaveGame) =>
  runtime.runPromise(
    Effect.gen(function* () {
      const store = yield* SaveStore;
      yield* store.save(game);
      return game;
    })
  );

export const clearGame = () =>
  runtime.runPromise(
    Effect.gen(function* () {
      const store = yield* SaveStore;
      yield* store.clear;
    })
  );
