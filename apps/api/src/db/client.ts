import { and, desc, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { config } from '../config.ts';
import * as schema from './schema.ts';

export { schema };

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  role: 'user' | 'admin';
  provider: 'local' | 'github';
  createdAt: Date;
}

export interface SearchRecord {
  id: string;
  userId: string;
  origin: string;
  destination: string;
  date: string;
  prefs: unknown;
  status: 'pending' | 'done' | 'failed';
  computeMs: number | null;
  cacheKey: string;
  createdAt: Date;
  completedAt: Date | null;
}

export interface SavedTripRecord {
  id: string;
  userId: string;
  origin: string;
  destination: string;
  date: string;
  optionId: string;
  payload: unknown;
  createdAt: Date;
}

const pgClient = config.databaseUrl ? postgres(config.databaseUrl, { max: 5 }) : null;
export const db = pgClient ? drizzle(pgClient, { schema }) : null;
export const isPostgresEnabled = () => Boolean(db);

// In-process fallback store when Neon DATABASE_URL is not configured in local preview
const memUsers = new Map<string, UserRecord>();
const memSearches = new Map<string, SearchRecord>();
const memResults = new Map<string, unknown>();
const memSaved = new Map<string, SavedTripRecord>();

export async function pingDatabase(): Promise<'connected' | 'in-memory-fallback'> {
  if (!db) return 'in-memory-fallback';
  await db.execute(sql`select 1`);
  return 'connected';
}

export const repo = {
  async countUsers(): Promise<number> {
    if (db) {
      const rows = await db.select({ id: schema.users.id }).from(schema.users);
      return rows.length;
    }
    return memUsers.size;
  },

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    if (db) {
      const row = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
      return (row as UserRecord | undefined) ?? null;
    }
    for (const u of memUsers.values()) {
      if (u.email === email) return u;
    }
    return null;
  },

  async findUserById(id: string): Promise<UserRecord | null> {
    if (db) {
      const row = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
      return (row as UserRecord | undefined) ?? null;
    }
    return memUsers.get(id) ?? null;
  },

  async createUser(input: {
    email: string;
    passwordHash: string;
    role: 'user' | 'admin';
    provider: 'local' | 'github';
  }): Promise<UserRecord> {
    if (db) {
      const [row] = await db.insert(schema.users).values(input).returning();
      return row as UserRecord;
    }
    const row: UserRecord = {
      id: crypto.randomUUID(),
      email: input.email,
      passwordHash: input.passwordHash,
      role: input.role,
      provider: input.provider,
      createdAt: new Date(),
    };
    memUsers.set(row.id, row);
    return row;
  },

  async insertSearch(input: Omit<SearchRecord, 'createdAt' | 'completedAt' | 'computeMs' | 'status'> & {
    status?: 'pending' | 'done' | 'failed';
    computeMs?: number | null;
    completedAt?: Date | null;
  }): Promise<void> {
    if (db) {
      await db.insert(schema.searches).values({
        id: input.id,
        userId: input.userId,
        origin: input.origin,
        destination: input.destination,
        date: input.date,
        prefs: input.prefs,
        status: input.status ?? 'pending',
        computeMs: input.computeMs ?? null,
        cacheKey: input.cacheKey,
        completedAt: input.completedAt ?? null,
      });
      return;
    }
    memSearches.set(input.id, {
      id: input.id,
      userId: input.userId,
      origin: input.origin,
      destination: input.destination,
      date: input.date,
      prefs: input.prefs,
      status: input.status ?? 'pending',
      computeMs: input.computeMs ?? null,
      cacheKey: input.cacheKey,
      createdAt: new Date(),
      completedAt: input.completedAt ?? null,
    });
  },

  async findSearchById(id: string): Promise<SearchRecord | null> {
    if (db) {
      const row = await db.query.searches.findFirst({ where: eq(schema.searches.id, id) });
      return (row as SearchRecord | undefined) ?? null;
    }
    return memSearches.get(id) ?? null;
  },

  async markSearchDone(id: string, computeMs: number, payload: unknown): Promise<void> {
    if (db) {
      await db.insert(schema.routeResults).values({ searchId: id, payload }).onConflictDoNothing();
      await db
        .update(schema.searches)
        .set({ status: 'done', computeMs, completedAt: new Date() })
        .where(eq(schema.searches.id, id));
      return;
    }
    memResults.set(id, payload);
    const existing = memSearches.get(id);
    if (existing) {
      existing.status = 'done';
      existing.computeMs = computeMs;
      existing.completedAt = new Date();
    }
  },

  async markSearchFailed(id: string): Promise<void> {
    if (db) {
      await db.update(schema.searches).set({ status: 'failed' }).where(eq(schema.searches.id, id));
      return;
    }
    const existing = memSearches.get(id);
    if (existing) existing.status = 'failed';
  },

  async getStoredResult(searchId: string): Promise<unknown | null> {
    if (db) {
      const row = await db.query.routeResults.findFirst({
        where: eq(schema.routeResults.searchId, searchId),
      });
      return row?.payload ?? null;
    }
    return memResults.get(searchId) ?? null;
  },

  async listRecentSearches(limit = 20): Promise<SearchRecord[]> {
    if (db) {
      const rows = await db
        .select()
        .from(schema.searches)
        .orderBy(desc(schema.searches.createdAt))
        .limit(limit);
      return rows as SearchRecord[];
    }
    return Array.from(memSearches.values())
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  },

  async listSavedTrips(userId: string): Promise<SavedTripRecord[]> {
    if (db) {
      const rows = await db
        .select()
        .from(schema.savedTrips)
        .where(eq(schema.savedTrips.userId, userId))
        .orderBy(desc(schema.savedTrips.createdAt));
      return rows as SavedTripRecord[];
    }
    return Array.from(memSaved.values())
      .filter((t) => t.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  },

  async saveTrip(input: Omit<SavedTripRecord, 'id' | 'createdAt'>): Promise<SavedTripRecord> {
    if (db) {
      const [row] = await db.insert(schema.savedTrips).values(input).returning();
      return row as SavedTripRecord;
    }
    const row: SavedTripRecord = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: new Date(),
    };
    memSaved.set(row.id, row);
    return row;
  },

  async deleteSavedTrip(userId: string, id: string): Promise<boolean> {
    if (db) {
      const deleted = await db
        .delete(schema.savedTrips)
        .where(and(eq(schema.savedTrips.id, id), eq(schema.savedTrips.userId, userId)))
        .returning({ id: schema.savedTrips.id });
      return deleted.length > 0;
    }
    const existing = memSaved.get(id);
    if (!existing || existing.userId !== userId) return false;
    memSaved.delete(id);
    return true;
  },
};
