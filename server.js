// ExpenseFlow server. No packages needed, only Node 20.6 or newer.
// It serves the page and passes each claim to n8n. The secret stays here, never in the browser.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { checkClaim } = require('./docs/rules.js');

const PUBLIC = path.join(__dirname, 'docs');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.csv': 'text/csv; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8',
};

function createServer(env = process.env) {
  const { N8N_WEBHOOK_URL: url = '', N8N_SECRET: secret = '', SHEET_URL: sheet = '' } = env;
  const timeout = Number(env.N8N_TIMEOUT_MS) || 20000;

  const send = (res, code, data) => {
    res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  };

  async function claim(req, res) {
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return send(res, 415, { message: 'Send JSON' });
    let raw = '';
    for await (const part of req) {
      raw += part;
      if (raw.length > 10000) { send(res, 413, { message: 'Claim is too large' }); return req.destroy(); }
    }
    let body;
    try { body = JSON.parse(raw); } catch { return send(res, 400, { message: 'Claim is not valid JSON' }); }

    // First check here, so a wrong form never reaches n8n. n8n checks again.
    const check = checkClaim(body);
    if (!check.ok) return send(res, 400, { message: 'Check the marked fields', errors: check.errors });
    if (!url || !secret) return send(res, 503, { message: 'n8n is not connected. Fill in the .env file.' });

    let answer;
    let data;
    try {
      answer = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-expense-secret': secret },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeout),
      });
      data = await answer.json().catch(() => null);
    } catch (e) {
      console.error('n8n did not answer:', e.message);
      return send(res, 504, { message: 'n8n did not answer. Check the sheet before you send this bill again.' });
    }
    if ([200, 400, 409].includes(answer.status) && data && data.message) return send(res, answer.status, data);
    console.error('n8n answered with status', answer.status);
    const hint = { 403: ' The secret in .env and in n8n is not the same.', 404: ' Is the workflow published?' }[answer.status] || '';
    send(res, 502, { message: 'The claim was not saved.' + hint });
  }

  function file(req, res) {
    let name;
    try { name = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
    if (name.endsWith('/')) name += 'index.html';
    const full = path.join(PUBLIC, name);
    if (!full.startsWith(PUBLIC + path.sep)) { res.writeHead(404); return res.end('Not found'); }
    fs.readFile(full, (err, buf) => {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
      res.end(req.method === 'HEAD' ? undefined : buf);
    });
  }

  return http.createServer((req, res) => {
    const route = req.url.split('?')[0];
    if (route === '/api/status') return send(res, 200, { connected: Boolean(url && secret), sheet });
    if (route === '/api/claims') {
      if (req.method !== 'POST') return send(res, 405, { message: 'Use POST' });
      return claim(req, res).catch((e) => { console.error(e); if (!res.headersSent) send(res, 500, { message: 'The claim was not saved.' }); });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    file(req, res);
  });
}

if (require.main === module) {
  const port = process.env.PORT || 3000;
  createServer().listen(port, () => {
    console.log('ExpenseFlow is open at http://localhost:' + port);
    if (!process.env.N8N_WEBHOOK_URL || !process.env.N8N_SECRET) console.log('n8n is not connected yet, so the page runs as a demo. See README, step 5.');
  });
}
module.exports = { createServer };
