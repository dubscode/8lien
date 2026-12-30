import { integer, pgTable, text } from 'drizzle-orm/pg-core';

export const players = pgTable('players', {
  playerId: text('player_id').primaryKey(),
  name: text('name'),
  gamesPlayed: integer('games_played').notNull(),
  gamesSurvived: integer('games_survived').notNull()
});

export * from './auth-schema';
