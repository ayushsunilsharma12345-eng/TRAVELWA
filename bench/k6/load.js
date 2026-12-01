import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const API = __ENV.API_URL || 'http://localhost:3001';
const LABEL = __ENV.LABEL || 'cache';
const DATE_POOL = Number(__ENV.DATE_POOL || 5);
const CITIES = [
  'Mumbai', 'Pune', 'Solapur', 'Hyderabad', 'Bengaluru', 'Chennai',
  'Delhi', 'Jaipur', 'Ahmedabad', 'Kolkata', 'Goa', 'Nagpur',
];

const e2eRouteMs = new Trend('e2e_route_ms', true);

export const options = {
  scenarios: {
    load: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '15s', target: 10 },
        { duration: '30s', target: 25 },
        { duration: '15s', target: 0 },
      ],
    },
  },
};

export function setup() {
  const email = `k6+${Date.now()}@example.com`;
  const res = http.post(
    `${API}/api/auth/register`,
    JSON.stringify({ email, password: 'k6-benchmark-password' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  check(res, { 'registered test user': (r) => r.status === 200 });
  return { token: res.json('token') };
}

export default function (data) {
  const i = Math.floor(Math.random() * CITIES.length);
  let j = Math.floor(Math.random() * CITIES.length);
  if (j === i) j = (i + 1) % CITIES.length;

  const dayOffset = 1 + Math.floor(Math.random() * DATE_POOL);
  const date = new Date(Date.now() + dayOffset * 86400_000).toISOString().slice(0, 10);
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${data.token}` };

  const t0 = Date.now();
  const searchRes = http.post(
    `${API}/api/routes/search`,
    JSON.stringify({
      origin: CITIES[i],
      destination: CITIES[j],
      date,
      weights: { time: 0.4, cost: 0.35, co2: 0.15, transfers: 0.1 },
    }),
    { headers, tags: { name: 'search' } },
  );

  check(searchRes, { 'search accepted': (r) => r.status === 200 || r.status === 202 });

  if (searchRes.status === 200) {
    e2eRouteMs.add(Date.now() - t0);
  } else if (searchRes.status === 202) {
    const id = searchRes.json('searchId');
    for (let k = 0; k < 60; k++) {
      sleep(0.25);
      const poll = http.get(`${API}/api/routes/${id}`, { headers, tags: { name: 'poll' } });
      if (poll.status === 200 && poll.json('status') === 'done') {
        e2eRouteMs.add(Date.now() - t0);
        break;
      }
      if (poll.json('status') === 'failed') break;
    }
  }
  sleep(0.2);
}

export function handleSummary(data) {
  return {
    [`bench/results/k6-${LABEL}.json`]: JSON.stringify(data, null, 2),
  };
}
