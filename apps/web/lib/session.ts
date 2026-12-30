import 'server-only';

import { Auth } from '@8lien/auth';
import { Effect } from 'effect';
import { headers } from 'next/headers';

// The signed-in account of the current request, or null.
export const currentUser = Effect.gen(function* () {
  const auth = yield* Auth;
  return yield* auth.user(yield* Effect.promise(() => headers()));
});
