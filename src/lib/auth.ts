import { createSignal } from 'solid-js';

export interface SessionUser {
  id: string;
  email: string;
  role: 'user' | 'admin';
}

// Held strictly in JS memory (never localStorage/sessionStorage)
const [token, setToken] = createSignal<string | null>(null);
const [user, setUser] = createSignal<SessionUser | null>(null);

export const auth = {
  token,
  user,
  isAuthenticated: () => Boolean(token()),
  setSession(nextToken: string, nextUser: SessionUser) {
    setToken(nextToken);
    setUser(nextUser);
  },
  clear() {
    setToken(null);
    setUser(null);
  },
};
