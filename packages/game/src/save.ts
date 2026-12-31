import { Context, Effect, Schema } from 'effect';

import { ARMOR } from './content';

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

const Weapon = Schema.Literals([
  'cutter',
  'claws',
  'pistol',
  'scatter',
  'repeater',
  'lance',
  'flamer'
]);

const Armor = Schema.Literals(['vest', 'hardsuit']);

const PackItem = Schema.Literals([
  'medkit',
  'stim',
  'vest',
  'hardsuit',
  'key-red',
  'key-green',
  'key-blue'
]);

const Character = Schema.Literals(['ripley', 'hicks', 'bishop', 'alien']);

const Loot = Schema.Struct({
  kind: Schema.Union([Weapon, Armor]),
  rarity: Schema.Literals(['uncommon', 'rare', 'epic']),
  bonus: Schema.Record(Schema.String, Schema.Finite)
});

const place = {
  character: Character,
  x: Schema.Finite,
  z: Schema.Finite,
  yaw: Schema.Finite,
  health: Schema.Finite,
  weapons: Schema.Array(Weapon),
  weapon: Weapon,
  pack: Schema.Array(PackItem)
};

export const PlayerSave = Schema.Struct({
  ...place,
  ammo: Schema.Struct({
    rivets: Count,
    shells: Count,
    cells: Count,
    fuel: Count
  }),
  // Armor keeps what it absorbs and how much it can take, because found armor differs from piece to piece.
  armor: Schema.NullOr(
    Schema.Struct({
      id: Armor,
      durability: Schema.Finite,
      max: Schema.Finite,
      absorb: Schema.Finite
    })
  ),
  difficulty: Schema.Literals(['easy', 'normal', 'hard']),
  xp: Count,
  points: Count,
  stats: Schema.Struct({ vigor: Count, aim: Count, agility: Count }),
  scrap: Count,
  // Workbench tiers and the found version in use, by weapon.
  tiers: Schema.Record(Schema.String, Count),
  fitted: Schema.Record(Schema.String, Loot),
  loot: Schema.Array(Loot)
});

const level = {
  level: Count,
  // Ids of enemies killed, pickups taken and doors unlocked on the current level.
  killed: Schema.Array(Count),
  taken: Schema.Array(Count),
  unlocked: Schema.Array(Count),
  // One character per map cell, '1' when the player has seen it.
  seen: Schema.String,
  kills: Count,
  seconds: Schema.Finite
};

export const SaveGame = Schema.Struct({
  version: Schema.Literal(2),
  ...level,
  player: PlayerSave,
  // Ids of the crates broken on the current level.
  broken: Schema.Array(Count)
});

// The save of the game before it had levels, loot and scrap.
const FirstSave = Schema.Struct({
  version: Schema.Literal(1),
  ...level,
  player: Schema.Struct({
    ...place,
    ammo: Schema.Struct({ rivets: Count, shells: Count, cells: Count }),
    armor: Schema.NullOr(
      Schema.Struct({ id: Armor, durability: Schema.Finite })
    )
  })
});

export type PlayerSave = typeof PlayerSave.Type;
export type SaveGame = typeof SaveGame.Type;
export type PackItem = typeof PackItem.Type;

export const PROGRESS = {
  difficulty: 'normal',
  xp: 0,
  points: 0,
  stats: { vigor: 0, aim: 0, agility: 0 },
  scrap: 0,
  tiers: {},
  fitted: {},
  loot: []
} satisfies Partial<PlayerSave>;

const decodeAny = Schema.decodeUnknownEffect(
  Schema.Union([SaveGame, FirstSave])
);

// Reads a save of either version; an old one comes back as a new one with no progress yet.
export const decodeSave = (input: unknown) =>
  Effect.map(decodeAny(input), (save): SaveGame => {
    if (save.version === 2) return save;
    const { player } = save;
    return {
      ...save,
      version: 2,
      broken: [],
      player: {
        ...player,
        ...PROGRESS,
        ammo: { ...player.ammo, fuel: 0 },
        armor: player.armor && {
          ...player.armor,
          max: ARMOR[player.armor.id].durability,
          absorb: ARMOR[player.armor.id].absorb
        }
      }
    };
  });

export class SaveError extends Schema.TaggedError<SaveError>()('SaveError', {
  reason: Schema.Literals(['signed-out', 'invalid', 'unavailable'])
}) {}

// Where a game is kept. The site keeps it with the signed-in account; another host can keep it elsewhere.
export class SaveStore extends Context.Service<
  SaveStore,
  {
    readonly load: Effect.Effect<SaveGame | null, SaveError>;
    save(game: SaveGame): Effect.Effect<void, SaveError>;
    readonly clear: Effect.Effect<void, SaveError>;
  }
>()('@8lien/game/SaveStore') {}
