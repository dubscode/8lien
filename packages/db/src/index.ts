import { Context, Effect, Layer, Schema } from 'effect';
import { drizzle } from 'drizzle-orm/neon-http';

export const db = drizzle(process.env.DATABASE_URL!);

export class DatabaseError extends Schema.TaggedError<DatabaseError>()(
  'DatabaseError',
  { cause: Schema.Defect() }
) {}

export class Database extends Context.Service<
  Database,
  {
    query<A>(
      run: (client: typeof db) => PromiseLike<A>
    ): Effect.Effect<A, DatabaseError>;
  }
>()('@8lien/db/Database') {
  static readonly layer = Layer.succeed(
    Database,
    Database.of({
      query: (run) =>
        Effect.tryPromise({
          try: () => Promise.resolve(run(db)),
          catch: (cause) => new DatabaseError({ cause })
        })
    })
  );
}
