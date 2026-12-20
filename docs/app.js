(() => {
  const { LIMITS, DEPARTMENTS, COLUMNS, checkClaim, todayIST } = window.ExpenseRules;
  const $ = (id) => document.getElementById(id);
  const form = $('form');
  const KEY = 'expenseflow-demo';
  const rs = (n) => '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const day = (back) => todayIST(new Date(Date.now() - back * 86400000));
  let live = false;
  let mine = [];
  let mark = null;

  // Made-up claims, so the sheet is not empty
  const seed = [
    { employee: 'Arjun Mehta', department: 'Engineering', category: 'Software', vendor: 'Pixel Fonts Store', billNumber: 'PF-5518', billDate: day(6), total: 1180, gst: 180 },
    { employee: 'Sara Thomas', department: 'HR', category: 'Meals', vendor: 'Green Leaf Cafe', billNumber: '30417', billDate: day(4), total: 2310, gst: 110 },
    { employee: 'Kabir Rao', department: 'Operations', category: 'Office supplies', vendor: 'Metro Stationers', billNumber: 'MS/884', billDate: day(3), total: 648.5, gst: 98.92 },
  ].map((c, i) => checkClaim(c, new Date(Date.now() - (6 - i * 2) * 3600000)).row);

  const samples = {
    small: { employee: 'Neha Verma', department: 'Sales', category: 'Travel', vendor: 'City Cabs', billNumber: 'CC-2291', billDate: day(1), total: 840, gst: 40 },
    big: { employee: 'Rohan Das', department: 'Sales', category: 'Hotel', vendor: 'Lakeview Residency', billNumber: 'LR-1046', billDate: day(2), total: 8960, gst: 960 },
    again: { employee: 'Arjun Mehta', department: 'Engineering', category: 'Software', vendor: 'pixel fonts store', billNumber: 'pf 5518', billDate: day(6), total: 1180, gst: 180 },
  };

  const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || []; } catch { return []; } };
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(mine)); } catch { /* private window */ } };
  const all = () => (live ? mine : [...seed, ...mine]);

  function fill(select, list) {
    select.append(new Option('Choose', ''), ...list.map((x) => new Option(x, x)));
  }

  function cell(tag, text, cls) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }

  const shown = COLUMNS.filter((c) => c !== 'Bill key');
  function draw() {
    const rows = all();
    $('rows').replaceChildren(...rows.map((r, i) => {
      const tr = document.createElement('tr');
      if (mark && mark.id === r['Claim ID']) tr.className = mark.type;
      tr.append(cell('td', i + 2, 'n'));
      for (const c of shown) {
        const num = c === 'Bill total' || c === 'GST in bill';
        tr.append(cell('td', num ? Number(r[c]).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : r[c],
          num ? 'num' : c === 'Status' ? 'st' + (r[c] === 'Approved' ? '' : ' wait') : ''));
      }
      return tr;
    }));
    const total = rows.reduce((s, r) => s + Math.round(r['Bill total'] * 100), 0) / 100;
    $('sum').textContent = rows.length + (rows.length === 1 ? ' claim, ' : ' claims, ') + rs(total);
    $('reset').hidden = !mine.length || live;
    $('csv').hidden = !rows.length;
    const tr = mark && $('rows').querySelector('.' + mark.type);
    if (tr) { const box = document.querySelector('.sheet'); box.scrollTop = tr.offsetTop - 70; box.scrollLeft = 0; }
  }

  function showErrors(errors = {}) {
    for (const el of form.querySelectorAll('[name]')) {
      const box = el.parentElement;
      box.querySelector('.err')?.remove();
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
      if (errors[el.name]) {
        const p = cell('p', errors[el.name], 'err');
        p.id = el.name + '-err';
        el.setAttribute('aria-invalid', 'true');
        el.setAttribute('aria-describedby', p.id);
        box.append(p);
      }
    }
    form.querySelector('[aria-invalid]')?.focus();
  }

  function say(type, message) {
    $('result').className = 'result ' + type;
    $('result').textContent = message;
  }

  function limit() {
    const c = form.category.value;
    $('limit').textContent = c ? `${c} bills up to ${rs(LIMITS[c])} are approved at once. Above that, a manager decides.` : 'Choose a category to see its limit.';
  }

  // Without n8n: the same steps, inside this page
  function demo(claim) {
    const r = checkClaim(claim);
    if (!r.ok) return { status: 400, data: { message: 'Check the marked fields', errors: r.errors } };
    const same = all().find((x) => x['Bill key'] === r.row['Bill key']);
    if (same) return { status: 409, data: { message: 'This bill is already claimed: ' + same['Claim ID'] } };
    return { status: 200, data: { message: 'Claim saved', claim: r.row } };
  }

  async function post(claim) {
    const res = await fetch('api/claims', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(claim) });
    return { status: res.status, data: await res.json() };
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const claim = Object.fromEntries(new FormData(form));
    $('send').disabled = true;
    $('send').textContent = 'Sending';
    mark = null;
    try {
      const { status, data } = live ? await post(claim) : demo(claim);
      showErrors(data.errors);
      if (status === 200) {
        mine.push(data.claim);
        if (!live) save();
        mark = { type: 'new', id: data.claim['Claim ID'] };
        const ok = data.claim.Status === 'Approved';
        say(ok ? 'ok' : 'wait', ok ? `Approved and saved: ${data.claim['Claim ID']}` : `Saved, needs approval: ${data.claim.Reason}`);
        form.reset();
        $('sample').value = '';
        limit();
      } else {
        const id = (data.message.match(/EXP-\S+/) || [])[0];
        if (status === 409 && id) mark = { type: 'hit', id };
        say('no', data.message);
      }
    } catch {
      say('no', 'The server did not answer. Check the sheet before you send this bill again.');
    }
    draw();
    $('send').disabled = false;
    $('send').textContent = 'Send claim';
  });

  $('sample').addEventListener('change', (e) => {
    const s = samples[e.target.value];
    if (!s) return;
    showErrors();
    for (const k in s) form[k].value = s[k];
    limit();
    mark = null;
    say('', 'Ready to send.');
    draw();
  });
  form.category.addEventListener('change', limit);
  $('reset').addEventListener('click', () => { mine = []; mark = null; save(); say('', 'Your rows are cleared.'); draw(); });

  $('csv').addEventListener('click', () => {
    const safe = (v) => {
      let s = String(v);
      if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // Excel must not run it as a formula
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const csv = '\ufeff' + [shown, ...all().map((r) => shown.map((c) => r[c]))].map((r) => r.map(safe).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'expense-claims.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  fill(form.department, DEPARTMENTS);
  fill(form.category, Object.keys(LIMITS));
  form.billDate.max = day(0);
  $('letters').append(cell('th', ''), ...shown.map((_, i) => cell('th', String.fromCharCode(65 + i))));
  $('heads').append(cell('th', 1, 'n'), ...shown.map((c) => cell('th', c)));
  mine = load();
  draw();

  // With server.js running and .env filled in, the same page talks to the real n8n
  if (!location.hostname.endsWith('github.io')) {
    fetch('api/status').then((r) => (r.ok ? r.json() : null)).then((s) => {
      if (!s || !s.connected) return;
      live = true;
      mine = [];
      $('mode').textContent = 'Connected to n8n';
      $('mode').classList.add('live');
      $('about').textContent = 'n8n checks the bill, stops duplicates, applies the approval limit and adds the row to your Google Sheet. Claims you send now show below.';
      if (/^https:\/\//.test(s.sheet)) { $('open').href = s.sheet; $('open').hidden = false; }
      draw();
    }).catch(() => {});
  }
})();
