import { Account } from '@/components/game/account';
import Link from 'next/link';
import type { Metadata } from 'next';
import { Play } from '@/components/play/play';
import { currentUser } from '@/lib/session';
import { runtime } from '@/lib/runtime';

export const metadata: Metadata = {
  title: '8lien: Halcyon Deep',
  description:
    'A first-person pixel shooter. Explore a dead station, manage your pack, and fight the Vharn deck by deck.'
};

export default async function PlayPage() {
  const user = await runtime.runPromise(currentUser);

  if (user) return <Play playerName={user.name} />;

  return (
    <div className='font-pixel flex min-h-dvh w-full flex-col items-center justify-center gap-6 bg-black p-6 text-center text-white'>
      <h1 className='text-xl leading-9 text-teal-300 sm:text-2xl'>
        8lien: Halcyon Deep
      </h1>
      <p className='max-w-md text-[10px] leading-6 text-white/80 sm:text-xs'>
        Sign in to board. Your run is saved to your account, so you can leave
        the station and come back to the same deck.
      </p>
      <Account callbackURL='/play' className='w-full' />
      <Link
        href='/'
        className='text-[10px] text-white/70 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
      >
        Back to 8lien
      </Link>
    </div>
  );
}
