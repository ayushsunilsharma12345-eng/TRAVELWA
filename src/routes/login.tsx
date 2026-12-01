import { useNavigate } from '@solidjs/router';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { api } from '../lib/api';
import { auth, type SessionUser } from '../lib/auth';

export default function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = createSignal<'login' | 'register'>('login');
  const [email, setEmail] = createSignal('');
  const [password, setPassword] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [githubInfo, setGithubInfo] = createSignal<{
    configured: boolean;
    callbackUrl: string;
    url: string | null;
  } | null>(null);

  const handleOAuthMessage = (event: MessageEvent) => {
    const data = event.data as { type?: string; token?: string; user?: SessionUser } | null;
    if (!data || data.type !== 'OAUTH_AUTH_SUCCESS' || !data.token || !data.user) return;
    auth.setSession(data.token, data.user);
    navigate('/');
  };

  onMount(async () => {
    window.addEventListener('message', handleOAuthMessage);
    try {
      const gh = await api.githubAuthUrl();
      setGithubInfo(gh);
    } catch {
      // Ignore probe error
    }
  });

  onCleanup(() => {
    window.removeEventListener('message', handleOAuthMessage);
  });

  async function submitLocal(e: Event) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res =
        mode() === 'login'
          ? await api.login(email(), password())
          : await api.register(email(), password());
      auth.setSession(res.token, res.user);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  }

  async function startEphemeral() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.createSession();
      auth.setSession(res.token, res.user);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create workspace session');
    } finally {
      setBusy(false);
    }
  }

  async function startGithubOAuth() {
    setError(null);
    const info = githubInfo() ?? (await api.githubAuthUrl());
    setGithubInfo(info);
    if (!info.configured || !info.url) {
      setError('GitHub OAuth2 requires GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in server environment.');
      return;
    }
    window.open(info.url, 'wayline_github_oauth', 'width=600,height=700');
  }

  return (
    <div class="mx-auto max-w-md space-y-6">
      <div>
        <h1 class="font-display text-xl font-semibold text-slate-100">Account & Session</h1>
        <p class="mt-1 text-sm text-slate-400">
          JWT tokens are issued by Elysia (`@elysiajs/jwt`) and stored strictly in JavaScript memory.
        </p>
      </div>

      <Show when={auth.user()}>
        {(u) => (
          <section class="rounded-lg border border-slate-800 bg-[#111827] p-5">
            <div class="text-xs font-medium text-slate-400">Active Session</div>
            <div class="mt-1 font-mono text-sm text-slate-100">{u().email}</div>
            <div class="mt-1 text-xs text-sky-400">Role: {u().role}</div>
            <button
              type="button"
              onClick={() => auth.clear()}
              class="mt-4 rounded border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-rose-500/60 hover:text-rose-200"
            >
              Sign Out
            </button>
          </section>
        )}
      </Show>

      <section class="rounded-lg border border-slate-800 bg-[#111827] p-5">
        <div class="mb-4 flex border-b border-slate-800 text-xs font-medium">
          <button
            type="button"
            onClick={() => setMode('login')}
            class={`border-b-2 px-3 py-2 transition-colors ${
              mode() === 'login' ? 'border-sky-400 text-slate-100' : 'border-transparent text-slate-400'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            class={`border-b-2 px-3 py-2 transition-colors ${
              mode() === 'register' ? 'border-sky-400 text-slate-100' : 'border-transparent text-slate-400'
            }`}
          >
            Create Account
          </button>
        </div>

        <Show when={error()}>
          {(msg) => (
            <div class="mb-4 rounded border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {msg()}
            </div>
          )}
        </Show>

        <form onSubmit={(e) => void submitLocal(e)} class="space-y-3">
          <div>
            <label for="auth-email" class="mb-1 block text-xs font-medium text-slate-400">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email()}
              onInput={(e) => setEmail(e.currentTarget.value)}
              placeholder="traveler@example.com"
              class="w-full rounded-md border border-slate-700 bg-[#0b1120] px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label for="auth-password" class="mb-1 block text-xs font-medium text-slate-400">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minlength={mode() === 'register' ? 8 : 1}
              value={password()}
              onInput={(e) => setPassword(e.currentTarget.value)}
              placeholder={mode() === 'register' ? 'Minimum 8 characters' : '••••••••'}
              class="w-full rounded-md border border-slate-700 bg-[#0b1120] px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={busy()}
            class="w-full rounded-md bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-60"
          >
            {busy() ? 'Authenticating…' : mode() === 'login' ? 'Sign In' : 'Register'}
          </button>
        </form>

        <div class="mt-4 space-y-2 border-t border-slate-800 pt-4">
          <button
            type="button"
            disabled={busy()}
            onClick={() => void startEphemeral()}
            class="w-full rounded-md border border-slate-700 bg-[#0b1120] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500"
          >
            Continue with Ephemeral Session
          </button>

          <Show when={githubInfo()?.configured}>
            <button
              type="button"
              onClick={() => void startGithubOAuth()}
              class="w-full rounded-md border border-slate-700 bg-[#0b1120] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-sky-500/60 hover:text-sky-300"
            >
              Connect GitHub OAuth2
            </button>
          </Show>
        </div>
      </section>
    </div>
  );
}
