/**
 * End-to-end safety test against real API + signaling processes, a throwaway
 * SQLite file and a private redis. Run: npm run test:safety (after a build).
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { io } = createRequire(join(root, 'packages/frontend/package.json'))('socket.io-client');
const dir = mkdtempSync(join(tmpdir(), 'dirmegle-safety-'));
const API = 'http://127.0.0.1:14500', SIG = 'http://127.0.0.1:14501';
const env = {
  ...process.env, NODE_ENV: 'production', HOST: '127.0.0.1', JWT_SECRET: 'test-jwt', INTERNAL_API_TOKEN: 'test-internal',
  OWNER_API_TOKEN: 'test-owner', DATABASE_PATH: join(dir, 'test.db'), API_INTERNAL_URL: API, GROWTH_TRICKLE: '0',
  MODERATION_ALERT_SCRIPT: '', REDIS_HOST: '127.0.0.1', REDIS_PORT: '16399', REDIS_PASSWORD: '', REDIS_DB: '2',
};
const procs = [];
const run = (cmd, args, extra = {}) => {
  const p = spawn(cmd, args, { env: { ...env, ...extra }, cwd: dir, stdio: process.env.VERBOSE ? 'inherit' : 'ignore' });
  procs.push(p);
  return p;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, what) => {
  for (let i = 0; i < 100; i++) { try { if (await fn()) return; } catch {} await sleep(200); }
  throw new Error(`timed out: ${what}`);
};
const once = (s, ev, ms = 8000) => new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error(`no ${ev}`)), ms);
  s.once(ev, (d) => { clearTimeout(t); res(d); });
});
const owner = (path, body) => fetch(API + path, {
  method: body ? 'POST' : 'GET', headers: { 'x-owner-token': 'test-owner', 'content-type': 'application/json' }, body: body && JSON.stringify(body),
});
const internal = (body) => fetch(`${API}/internal/safety/report`, {
  method: 'POST', headers: { 'x-internal-token': 'test-internal', 'content-type': 'application/json' }, body: JSON.stringify(body),
}).then((r) => r.json());

let n = 0;
async function person(name) {
  const r = await (await fetch(`${API}/api/auth/register`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': `10.0.0.${++n}` },
    body: JSON.stringify({ username: name, email: `${name}@example.com`, password: 'Password1', sex: 'male', country: 'Canada', countryCode: 'CA' }),
  })).json();
  assert.ok(r.success, JSON.stringify(r));
  return { id: r.data.user.id, token: r.data.token };
}
async function connect(p) {
  p.s = io(SIG, { auth: { token: p.token }, transports: ['websocket'], forceNew: true, reconnection: false });
  await once(p.s, 'connection:established');
  await sleep(150);
  return p;
}
const join_ = (p) => p.s.emit('matchmaking:join', { mode: 'solo' });
async function match(a, b) {
  const got = Promise.all([once(a.s, 'match:joined'), once(b.s, 'match:joined')]);
  join_(a); join_(b);
  return got;
}
const report = (a, b, reason, extra = {}) => a.s.timeout(5000).emitWithAck('match:report', { odificuserId: b.id, reason, ...extra });
const ok = (what) => console.log('  ok', what);

let code = 0;
try {
  run('redis-server', ['--port', '16399', '--save', '', '--dir', dir]);
  run(process.execPath, [join(root, 'packages/api/dist/index.js')], { PORT: '14500' });
  run(process.execPath, [join(root, 'packages/signaling/dist/index.js')], { PORT: '14501' });
  await until(async () => (await fetch(`${API}/health`)).ok, 'api');
  await until(async () => (await fetch(`${SIG}/health`)).ok, 'signaling');

  const [a, b, c, d] = await Promise.all(['alice', 'bobby', 'carol', 'david'].map(person));

  const forged = [Buffer.from(JSON.stringify({ userId: a.id, username: 'alice' })).toString('base64'),
    a.token.replace(/\.[^.]+$/, '.AAAA'),
    `${Buffer.from('{"alg":"none"}').toString('base64url')}.${a.token.split('.')[1]}.`];
  for (const token of forged) {
    const s = io(SIG, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
    assert.equal((await once(s, 'connection:error')).code, 'AUTH_FAILED');
    s.disconnect();
  }
  ok('forged logins are refused');

  await Promise.all([a, b, c, d].map(connect));
  assert.equal((await report(a, b, 'spam')).ok, false);
  ok('cannot report someone you never met');

  await match(a, b);
  let leaked = false;
  a.s.on('webrtc:offer', () => { leaked = true; });
  c.s.emit('webrtc:offer', { targetUserId: a.id, sdp: {} });
  const relayed = once(a.s, 'webrtc:offer');
  await sleep(300);
  assert.equal(leaked, false);
  b.s.emit('webrtc:offer', { targetUserId: a.id, sdp: { type: 'offer', sdp: 'x' } });
  await relayed;
  ok('video calls only reach people in the same match');

  const ended = once(a.s, 'match:ended');
  const left = once(b.s, 'match:participant_left');
  assert.deepEqual(await report(a, b, 'spam', { details: 'ads' }), { ok: true, suspended: false });
  await ended; assert.equal((await left).odificuserId, a.id);
  b.s.emit('match:leave'); await sleep(300);
  ok('a report is stored and ends the match');
  assert.equal((await report(a, b, 'nonsense')).ok, false);
  ok('a report that cannot be stored says so');

  let paired = false;
  a.s.on('match:joined', () => { paired = true; });
  join_(a); join_(b); await sleep(3500);
  assert.equal(paired, false);
  ok('blocked people are never paired again');
  const withC = once(c.s, 'match:joined');
  join_(c);
  const met = (await withC).participants.map((p) => p.odificuserId).find((x) => x !== c.id);
  const partner = met === a.id ? a : b;
  ok('a block does not hold up anyone else');

  const kicked = once(partner.s, 'matchmaking:error');
  assert.deepEqual(await report(c, partner, 'underage', { block: false }), { ok: true, suspended: true });
  assert.equal((await kicked).code, 'SUSPENDED');
  const refused = once(partner.s, 'matchmaking:error');
  join_(partner);
  assert.equal((await refused).code, 'SUSPENDED');
  ok('an underage report pauses the account and it cannot queue');

  for (const [i, r] of [a, b, c].entries()) {
    const res = await internal({ reporterId: r.id, reportedId: d.id, matchId: null, reason: 'harassment', block: false });
    assert.equal(res.suspended, i === 2);
  }
  ok('three different reporters pause an account, two do not');

  assert.equal((await fetch(`${API}/api/moderation`)).status, 401);
  assert.equal((await fetch(`${API}/internal/safety/${a.id}`)).status, 401);
  let list = await (await owner('/api/moderation')).json();
  assert.equal(list.pending[0].userId, partner.id);
  assert.equal((await owner('/api/moderation/action', { userId: partner.id, action: 'clear' })).status, 200);
  assert.equal((await owner('/api/moderation/action', { userId: d.id, action: 'ban' })).status, 200);
  list = await (await owner('/api/moderation')).json();
  assert.ok(!list.pending.some((p) => p.userId === partner.id));
  assert.ok(list.suspended.find((p) => p.userId === d.id).suspendedUntil.startsWith('9999'));
  const banned = once(d.s, 'matchmaking:error'); join_(d);
  assert.match((await banned).message, /banned/);
  ok('only the owner can review; clearing and banning work');

  const e = await person('erin1');
  const targets = [];
  for (let i = 0; i < 11; i++) targets.push(await person(`target${i}`));
  const results = [];
  for (const t of targets) results.push(await internal({ reporterId: e.id, reportedId: t.id, matchId: null, reason: 'threats', block: true }));
  assert.equal(results[10].status, 'limited'); assert.equal(results[10].suspended, false);
  ok('the 11th report in a day pauses nobody');
  console.log('all passed');
} catch (err) {
  console.error('FAILED', err); code = 1;
} finally {
  procs.forEach((p) => p.kill('SIGKILL'));
  rmSync(dir, { recursive: true, force: true });
  process.exit(code);
}
