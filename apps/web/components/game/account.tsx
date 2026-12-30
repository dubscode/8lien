'use client';

import { Effect, Schema } from 'effect';
import { fromPromise, setup } from 'xstate';
import { authClient } from '@8lien/auth/client';
import { useMachine } from '@xstate/react';

class SignInError extends Schema.TaggedError<SignInError>()('SignInError', {
  message: Schema.String
}) {}

const signIn = Effect.fn('signIn')(function* (callbackURL?: string) {
  const { error } = yield* Effect.promise(() =>
    authClient.signIn.social({ provider: 'google', callbackURL })
  );
  if (error) {
    return yield* new SignInError({ message: error.message ?? 'unknown' });
  }
});

const signOut = Effect.promise(() => authClient.signOut()).pipe(
  Effect.andThen(Effect.sync(() => window.location.reload()))
);

// Signing in hands the page to Google, so `leaving` only ends when the page does.
const accountMachine = setup({
  types: {
    input: {} as { callbackURL?: string },
    context: {} as { callbackURL?: string },
    events: {} as { type: 'SIGN_IN' } | { type: 'SIGN_OUT' }
  },
  actors: {
    signIn: fromPromise<void, string | undefined>(({ input }) =>
      Effect.runPromise(signIn(input))
    ),
    signOut: fromPromise(() => Effect.runPromise(signOut))
  }
}).createMachine({
  id: 'account',
  context: ({ input }) => input,
  initial: 'idle',
  states: {
    idle: { on: { SIGN_IN: 'signingIn', SIGN_OUT: 'signingOut' } },
    failed: { on: { SIGN_IN: 'signingIn', SIGN_OUT: 'signingOut' } },
    signingIn: {
      invoke: {
        src: 'signIn',
        input: ({ context }) => context.callbackURL,
        onDone: 'leaving',
        onError: 'failed'
      }
    },
    signingOut: {
      invoke: { src: 'signOut', onDone: 'leaving', onError: 'idle' }
    },
    leaving: {}
  }
});

const buttonClass =
  'flex h-9 items-center gap-2 border-2 border-primary/50 bg-black px-3 text-white transition-colors hover:border-primary hover:bg-primary/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60';

function GoogleMark() {
  return (
    <svg viewBox='0 0 48 48' className='size-4' aria-hidden='true'>
      <path
        fill='#EA4335'
        d='M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z'
      />
      <path
        fill='#4285F4'
        d='M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z'
      />
      <path
        fill='#FBBC05'
        d='M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z'
      />
      <path
        fill='#34A853'
        d='M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z'
      />
    </svg>
  );
}

export function Account({
  callbackURL,
  className = 'mt-3 w-full pr-12'
}: {
  callbackURL?: string;
  className?: string;
}) {
  const { data: session, isPending } = authClient.useSession();
  const [state, send] = useMachine(accountMachine, { input: { callbackURL } });
  const failed = state.matches('failed');
  const busy = !failed && !state.matches('idle');

  return (
    <div
      className={`font-pixel flex min-h-9 flex-wrap items-center justify-center gap-x-3 gap-y-2 text-[10px] ${className}`}
    >
      {isPending ? null : session ? (
        <>
          <p className='max-w-[55vw] truncate text-gray-400'>
            Player <span className='text-green-500'>{session.user.name}</span>
          </p>
          <button
            className={buttonClass}
            onClick={() => send({ type: 'SIGN_OUT' })}
            disabled={busy}
          >
            Sign out
          </button>
        </>
      ) : (
        <button
          className={buttonClass}
          onClick={() => send({ type: 'SIGN_IN' })}
          disabled={busy}
        >
          <GoogleMark />
          {busy ? 'Opening Google...' : 'Sign in with Google'}
        </button>
      )}
      {failed && (
        <p role='alert' className='w-full text-center text-red-400'>
          Google sign-in did not start. Try again.
        </p>
      )}
    </div>
  );
}
