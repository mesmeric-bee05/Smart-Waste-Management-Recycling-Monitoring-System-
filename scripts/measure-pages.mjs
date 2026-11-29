// Measure server response times for the console pages with a signed-in session.
// Usage: node scripts/measure-pages.mjs [baseUrl]
// Signs in through the credentials provider, then times each page three times
// and reports the median time to first byte and the total response time.
import "dotenv/config";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:3001";
const email = process.env.INITIAL_ADMIN_EMAIL;
const password = process.env.INITIAL_ADMIN_PASSWORD;
if (!email || !password) throw new Error("INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD must be set.");

const ROUTES = [
  "/login",
  "/dashboard",
  "/collections",
  "/collection-points",
  "/requests",
  "/reports",
  "/telemetry",
  "/recycling",
  "/audit",
  "/settings",
];

const jar = new Map();

function storeCookies(response) {
  for (const cookie of response.headers.getSetCookie?.() ?? []) {
    const [pair] = cookie.split(";");
    const index = pair.indexOf("=");
    jar.set(pair.slice(0, index), pair.slice(index + 1));
  }
}

function cookieHeader() {
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function signIn() {
  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`);
  storeCookies(csrfResponse);
  const { csrfToken } = await csrfResponse.json();

  const body = new URLSearchParams({ csrfToken, email, password, callbackUrl: `${baseUrl}/dashboard` });
  const response = await fetch(`${baseUrl}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader() },
    body,
    redirect: "manual",
  });
  storeCookies(response);
  if (![...jar.keys()].some((name) => name.includes("session-token"))) {
    throw new Error(`Sign-in did not return a session cookie (status ${response.status}).`);
  }
}

async function timeOnce(path) {
  const started = performance.now();
  const response = await fetch(`${baseUrl}${path}`, {
    headers: { cookie: cookieHeader() },
    redirect: "manual",
  });
  const firstByte = performance.now() - started;
  const body = await response.text();
  const total = performance.now() - started;
  return { status: response.status, firstByte, total, bytes: Buffer.byteLength(body) };
}

const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

await signIn();

const rows = [];
for (const path of ROUTES) {
  // One warm-up request so a cold route compilation is not reported as latency.
  await timeOnce(path);
  const samples = [];
  for (let run = 0; run < 3; run += 1) samples.push(await timeOnce(path));
  rows.push({
    path,
    status: samples[0].status,
    firstByte: median(samples.map(({ firstByte }) => firstByte)),
    total: median(samples.map(({ total }) => total)),
    kilobytes: Math.round(samples[0].bytes / 1024),
  });
}

console.log(`| Page | Status | Median TTFB | Median total | HTML |`);
console.log(`| --- | --- | --- | --- | --- |`);
for (const row of rows) {
  console.log(
    `| \`${row.path}\` | ${row.status} | ${row.firstByte.toFixed(0)} ms | ${row.total.toFixed(0)} ms | ${row.kilobytes} kB |`,
  );
}
