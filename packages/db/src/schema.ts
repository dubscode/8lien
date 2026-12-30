import { integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

import { user } from './auth-schema';

export const players = pgTable('players', {
  playerId: text('player_id').primaryKey(),
  name: text('name'),
  gamesPlayed: integer('games_played').notNull(),
  gamesSurvived: integer('games_survived').notNull()
});

// One saved game per account, kept as the document that the game package checks on read and write.
export const saves = pgTable('saves', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  data: jsonb('data').notNull(),
  updatedAt: timestamp('updated_at').notNull().defaultNow()
});

export * from './auth-schema';
