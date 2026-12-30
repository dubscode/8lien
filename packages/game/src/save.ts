import { Context, Effect, Schema } from 'effect';

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

const Weapon = Schema.Literals([
  'cutter',
  'pistol',
  'scatter',
  'repeater',
  'lance'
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

export const PlayerSave = Schema.Struct({
  character: Schema.Literals(['ripley', 'hicks', 'bishop', 'alien']),
  x: Schema.Finite,
  z: Schema.Finite,
  yaw: Schema.Finite,
  health: Schema.Finite,
  weapons: Schema.Array(Weapon),
  weapon: Weapon,
  ammo: Schema.Struct({ rivets: Count, shells: Count, cells: Count }),
  armor: Schema.NullOr(Schema.Struct({ id: Armor, durability: Schema.Finite })),
  pack: Schema.Array(PackItem)
});

export const SaveGame = Schema.Struct({
  version: Schema.Literal(1),
  level: Count,
  player: PlayerSave,
  // Ids of enemies killed, pickups taken and doors unlocked on the current level.
  killed: Schema.Array(Count),
  taken: Schema.Array(Count),
  unlocked: Schema.Array(Count),
  // One character per map cell, '1' when the player has seen it.
  seen: Schema.String,
  kills: Count,
  seconds: Schema.Finite
});

export type PlayerSave = typeof PlayerSave.Type;
export type SaveGame = typeof SaveGame.Type;
export type PackItem = typeof PackItem.Type;

export const decodeSave = Schema.decodeUnknownEffect(SaveGame);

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
