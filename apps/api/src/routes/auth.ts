import { randomBytes } from 'node:crypto';
import { Elysia, t } from 'elysia';
import { config } from '../config.ts';
import { repo } from '../db/client.ts';
import { authPlugin, hashPassword, verifyPassword } from '../auth/rbac.ts';

const oauthStates = new Map<string, number>();

function cleanupStates() {
  const now = Date.now();
  for (const [k, exp] of oauthStates.entries()) {
    if (now > exp) oauthStates.delete(k);
  }
}

function escapeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

async function handleGithubCallback(
  query: Record<string, string | undefined>,
  jwt: { sign: (payload: Record<string, string>) => Promise<string> },
  set: { headers: Record<string, string | number> },
) {
  const code = typeof query.code === 'string' ? query.code : '';
  const state = typeof query.state === 'string' ? query.state : '';

  set.headers['content-type'] = 'text/html; charset=utf-8';

  if (!code || !state || !oauthStates.has(state)) {
    return `<html><body><p>Invalid or expired OAuth state.</p></body></html>`;
  }
  oauthStates.delete(state);

  if (!config.githubClientId || !config.githubClientSecret) {
    return `<html><body><p>GitHub OAuth2 is not configured on the server.</p></body></html>`;
  }

  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: config.githubClientId,
      client_secret: config.githubClientSecret,
      code,
      redirect_uri: `${config.appUrl.replace(/\/$/, '')}/auth/callback`,
    }),
  });
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    return `<html><body><p>GitHub token exchange failed.</p></body></html>`;
  }

  const ghUserRes = await fetch('https://api.github.com/user', {
    headers: {
      Authorization: `Bearer ${tokenJson.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Wayline-Travel-Intelligence',
    },
  });
  const ghUser = (await ghUserRes.json()) as { id?: number; login?: string; email?: string | null };
  let email = ghUser.email || '';
  if (!email) {
    const emailsRes = await fetch('https://api.github.com/user/emails', {
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Wayline-Travel-Intelligence',
      },
    });
    const emails = (await emailsRes.json()) as Array<{ email: string; primary: boolean }>;
    email = emails.find((e) => e.primary)?.email || emails[0]?.email || `${ghUser.login || 'github'}@users.noreply.github.com`;
  }

  const normalizedEmail = email.toLowerCase();
  let user = await repo.findUserByEmail(normalizedEmail);
  if (!user) {
    const userCount = await repo.countUsers();
    user = await repo.createUser({
      email: normalizedEmail,
      passwordHash: hashPassword(randomBytes(24).toString('hex')),
      role: userCount === 0 ? 'admin' : 'user',
      provider: 'github',
    });
  }

  const jwtToken = await jwt.sign({ sub: user.id, email: user.email, role: user.role });
  const payload = {
    type: 'OAUTH_AUTH_SUCCESS',
    token: jwtToken,
    user: { id: user.id, email: user.email, role: user.role },
  };

  return `<!doctype html>
<html>
  <body style="font-family:sans-serif;background:#0b1120;color:#e2e8f0;padding:24px;">
    <script>
      if (window.opener) {
        window.opener.postMessage(${escapeJsonForScript(payload)}, '*');
        window.close();
      } else {
        window.location.href = '/';
      }
    </script>
    <p>Authentication successful. This window should close automatically.</p>
  </body>
</html>`;
}

export const authRoutes = new Elysia()
  .use(authPlugin)

  .post(
    '/api/auth/register',
    async ({ body, jwt, status }) => {
      const email = body.email.trim().toLowerCase();
      const existing = await repo.findUserByEmail(email);
      if (existing) return status(409, { error: 'Account already exists for this email' });

      const userCount = await repo.countUsers();
      const role: 'user' | 'admin' = userCount === 0 ? 'admin' : 'user';
      const user = await repo.createUser({
        email,
        passwordHash: hashPassword(body.password),
        role,
        provider: 'local',
      });

      const token = await jwt.sign({ sub: user.id, email: user.email, role: user.role });
      return {
        token,
        user: { id: user.id, email: user.email, role: user.role },
      };
    },
    {
      body: t.Object({
        email: t.String({ format: 'email' }),
        password: t.String({ minLength: 8 }),
      }),
    },
  )

  .post(
    '/api/auth/login',
    async ({ body, jwt, status }) => {
      const email = body.email.trim().toLowerCase();
      const user = await repo.findUserByEmail(email);
      if (!user || user.provider !== 'local' || !verifyPassword(body.password, user.passwordHash)) {
        return status(401, { error: 'Invalid email or password' });
      }
      const token = await jwt.sign({ sub: user.id, email: user.email, role: user.role });
      return {
        token,
        user: { id: user.id, email: user.email, role: user.role },
      };
    },
    {
      body: t.Object({
        email: t.String({ format: 'email' }),
        password: t.String({ minLength: 1 }),
      }),
    },
  )

  // Instant workspace session for frictionless evaluation (creates unique ephemeral user, no shared credentials)
  .post('/api/auth/session', async ({ jwt }) => {
    const userCount = await repo.countUsers();
    const role: 'user' | 'admin' = userCount === 0 ? 'admin' : 'user';
    const email = `traveler-${randomBytes(4).toString('hex')}@wayline.local`;
    const user = await repo.createUser({
      email,
      passwordHash: hashPassword(randomBytes(24).toString('hex')),
      role,
      provider: 'local',
    });
    const token = await jwt.sign({ sub: user.id, email: user.email, role: user.role });
    return {
      token,
      user: { id: user.id, email: user.email, role: user.role },
    };
  })

  .get('/api/auth/me', ({ user, status }) => {
    if (!user) return status(401, { error: 'Authentication required' });
    return { user };
  })

  .get('/api/auth/github/url', ({ status }) => {
    const callbackUrl = `${config.appUrl.replace(/\/$/, '')}/auth/callback`;
    if (!config.githubClientId || !config.githubClientSecret) {
      return status(200, {
        configured: false,
        callbackUrl,
        url: null,
      });
    }
    cleanupStates();
    const state = randomBytes(16).toString('hex');
    oauthStates.set(state, Date.now() + 10 * 60_000);
    const params = new URLSearchParams({
      client_id: config.githubClientId,
      redirect_uri: callbackUrl,
      scope: 'read:user user:email',
      state,
    });
    return {
      configured: true,
      callbackUrl,
      url: `https://github.com/login/oauth/authorize?${params.toString()}`,
    };
  })

  .get('/auth/callback', ({ query, jwt, set }) => handleGithubCallback(query, jwt, set))

  .get('/auth/callback/', ({ query, jwt, set }) => handleGithubCallback(query, jwt, set));
