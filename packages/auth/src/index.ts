import * as schema from '@8lien/db/schema';

import { Context, Effect, Layer, Schema } from 'effect';
import { betterAuth } from 'better-auth';
import { db } from '@8lien/db';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!
    }
  }
});

export class AuthError extends Schema.TaggedError<AuthError>()('AuthError', {
  cause: Schema.Defect()
}) {}

export class Auth extends Context.Service<
  Auth,
  {
    user(
      headers: Headers
    ): Effect.Effect<{ id: string; name: string } | null, AuthError>;
  }
>()('@8lien/auth/Auth') {
  static readonly layer = Layer.succeed(
    Auth,
    Auth.of({
      user: (headers) =>
        Effect.tryPromise({
          try: () => auth.api.getSession({ headers }),
          catch: (cause) => new AuthError({ cause })
        }).pipe(
          Effect.map((session) =>
            session ? { id: session.user.id, name: session.user.name } : null
          )
        )
    })
  );
}
