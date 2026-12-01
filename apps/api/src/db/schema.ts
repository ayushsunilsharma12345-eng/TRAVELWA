import { pgTable, uuid, text, integer, jsonb, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').$type<'user' | 'admin'>().notNull().default('user'),
  provider: text('provider').$type<'local' | 'github'>().notNull().default('local'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const searches = pgTable('searches', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  origin: text('origin').notNull(),
  destination: text('destination').notNull(),
  date: text('date').notNull(),
  prefs: jsonb('prefs').notNull(),
  status: text('status').$type<'pending' | 'done' | 'failed'>().notNull().default('pending'),
  computeMs: integer('compute_ms'),
  cacheKey: text('cache_key').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
});

export const routeResults = pgTable('route_results', {
  searchId: uuid('search_id')
    .primaryKey()
    .references(() => searches.id, { onDelete: 'cascade' }),
  payload: jsonb('payload').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const savedTrips = pgTable('saved_trips', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  origin: text('origin').notNull(),
  destination: text('destination').notNull(),
  date: text('date').notNull(),
  optionId: text('option_id').notNull(),
  payload: jsonb('payload').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
