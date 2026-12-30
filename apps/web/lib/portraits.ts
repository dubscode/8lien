import { CharacterId } from '@8lien/game';
import { sprites } from '@/lib/game';

// The maze game's cast, with the same pictures.
export const portraits: Record<CharacterId, string> = {
  ripley: sprites.woman,
  hicks: sprites.man,
  bishop: sprites.android,
  alien: sprites.xenomorph
};
