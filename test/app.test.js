const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { checkClaim, billKey } = require('../docs/rules.js');
const { createServer } = require('../server.js');

const now = new Date('2026-12-20T17:00:00Z');
const good = { employee: 'Neha Verma', department: 'Sales', category: 'Travel', vendor: 'City Cabs', billNumber: 'CC-2291', billDate: '2026-12-18', total: 840, gst: 40 };
const run = (change) => checkClaim({ ...good, ...change }, now);

test('a small claim is approved', () => {
  const r = run({});
  assert.equal(r.row.Status, 'Approved');
  assert.match(r.row['Claim ID'], /^EXP-20261220-[A-Z2-9]{5}$/);
  assert.equal(r.row.Submitted, '2026-12-20 22:30');
});
test('the limit itself is allowed, one paisa more is not', () => {
  assert.equal(run({ total: 3000 }).needsApproval, false);
  assert.equal(run({ total: 3000.01 }).needsApproval, true);
});
test('an old bill needs approval', () => assert.match(run({ billDate: '2026-09-01' }).row.Reason, /110 days old/));
test('wrong fields are named', () => {
  assert.deepEqual(Object.keys(run({ employee: '', total: -5, billDate: '2026-12-21' }).errors), ['employee', 'billDate', 'total']);
  assert.ok(run({ billDate: '2026-02-30' }).errors.billDate);
  assert.ok(run({ gst: 840 }).errors.gst);
  assert.ok(run({ category: 'toString' }).errors.category);
  assert.ok(run({ billNumber: '---' }).errors.billNumber);
  assert.equal(checkClaim(null, now).ok, false);
});
test('status sent by the browser is ignored', () => assert.equal(run({ total: 90000, Status: 'Approved', needsApproval: false }).row.Status, 'Needs approval'));
test('the same bill typed differently has the same key', () => {
  assert.equal(billKey('City Cabs', 'CC-2291'), billKey('city  cabs', 'cc 2291'));
  assert.notEqual(billKey('शर्मा ढाबा', '12'), billKey('वर्मा ढाबा', '12'));
});

test('server keeps the secret, passes answers on and hides files', async (t) => {
  let seen;
  let status = 200;
  const n8n = http.createServer((q, s) => { seen = q.headers['x-expense-secret']; s.writeHead(status); s.end(JSON.stringify({ message: 'from n8n' })); });
  await new Promise((r) => n8n.listen(0, r));
  const app = createServer({ N8N_WEBHOOK_URL: `http://localhost:${n8n.address().port}/`, N8N_SECRET: 'test-only' });
  await new Promise((r) => app.listen(0, r));
  t.after(() => { n8n.close(); app.close(); });
  const base = `http://localhost:${app.address().port}`;
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  const post = (body, type = 'application/json') => fetch(base + '/api/claims', { method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(body) });

  assert.equal((await post({ ...good, billDate: today })).status, 200);
  assert.equal(seen, 'test-only');
  assert.equal((await post({})).status, 400);
  assert.equal((await post(good, 'text/plain')).status, 415);
  status = 409; assert.equal((await post({ ...good, billDate: today })).status, 409);
  status = 403; assert.equal((await post({ ...good, billDate: today })).status, 502);
  const s = await (await fetch(base + '/api/status')).text();
  assert.ok(!s.includes('test-only'));
  for (const p of ['/..%2f.env', '/%2e%2e/server.js', '/../package.json']) assert.equal((await fetch(base + p)).status, 404);
});
