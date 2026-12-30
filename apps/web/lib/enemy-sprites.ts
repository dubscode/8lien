import { EnemyId } from '@8lien/game';
import alpha from '@/assets/game/alpha.png';
import android from '@/assets/game/android.png';
import chestburster from '@/assets/game/chestburster.png';
import facehugger from '@/assets/game/facehugger.png';
import queen from '@/assets/game/queen.png';
import xenomorph from '@/assets/game/xenomorph.png';

// One sheet per enemy, made from the maze game's sprites: walk, walk, attack, dead.
export const enemySprites: Record<EnemyId, string> = {
  facehugger: facehugger.src,
  xenomorph: xenomorph.src,
  chestburster: chestburster.src,
  android: android.src,
  alpha: alpha.src,
  queen: queen.src
};
