import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { jwt } from '@elysiajs/jwt';
import { Elysia } from 'elysia';
import { config } from '../config.ts';

export interface AuthUser {
  id: string;
  email: string;
  role: 'user' | 'admin';
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hex] = stored.split(':');
  if (!salt || !hex) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(hex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export const jwtPlugin = new Elysia({ name: 'jwt-plugin' }).use(
  jwt({
    name: 'jwt',
    secret: config.jwtSecret,
    exp: '7d',
  }),
);

export const authPlugin = new Elysia({ name: 'auth-plugin' })
  .use(jwtPlugin)
  .derive({ as: 'global' }, async ({ headers, jwt }) => {
    const authHeader = headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return { user: null as AuthUser | null };
    }
    const token = authHeader.slice(7).trim();
    if (!token) return { user: null as AuthUser | null };
    const payload = await jwt.verify(token);
    if (!payload || typeof payload.sub !== 'string' || typeof payload.email !== 'string') {
      return { user: null as AuthUser | null };
    }
    return {
      user: {
        id: payload.sub,
        email: payload.email,
        role: payload.role === 'admin' ? 'admin' : 'user',
      } as AuthUser,
    };
  });
