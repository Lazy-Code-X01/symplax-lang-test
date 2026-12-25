// A tiny app for testing a linked Postgres database on Symplax Apps.
// Each button press writes a row; the page shows the count and the latest rows read back from the database.
const express = require('express');
const { Pool } = require('pg');

const raw = process.env.DATABASE_URL;
if (!raw) console.error('DATABASE_URL is not set: link a Postgres database to this app.');

// Symplax's Postgres has SSL with its own certificate, so accept it without checking the chain if the URL asks for SSL.
let pool = null;
if (raw) {
  const url = new URL(raw);
  const mode = url.searchParams.get('sslmode');
  url.searchParams.delete('sslmode');
  pool = new Pool({ connectionString: url.toString(), ssl: mode && mode !== 'disable' ? { rejectUnauthorized: false } : false, max: 5 });
}

async function setup() {
  await pool.query(`CREATE TABLE IF NOT EXISTS clicks (
    id SERIAL PRIMARY KEY,
    note TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);
}

const VERSION = 'v2';
const app = express();
app.use(express.urlencoded({ extended: false }));
// One line per request, so each run has something of its own to read in the Logs tab.
app.use((req, res, next) => {
  res.on('finish', () => { if (req.path !== '/health') console.log(`[${VERSION}] ${req.method} ${req.path} ${res.statusCode}`); });
  next();
});

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

app.get('/', async (_req, res) => {
  if (!pool) return res.send(page('<p class="err">No database linked. Link a Postgres database to this app and redeploy.</p>'));
  try {
    const [{ rows: [c] }, { rows }, { rows: [v] }] = await Promise.all([
      pool.query('SELECT count(*)::int AS n FROM clicks'),
      pool.query('SELECT id, note, created_at FROM clicks ORDER BY id DESC LIMIT 20'),
      pool.query('SELECT version() AS v, pg_size_pretty(pg_database_size(current_database())) AS size'),
    ]);
    const list = rows.map((r) => `<li><div><b>#${r.id}</b> ${esc(r.note)}</div><span>${new Date(r.created_at).toISOString().replace('T', ' ').slice(0, 19)} UTC</span></li>`).join('');
    res.send(page(`
      <section class="card"><p class="big">${c.n.toLocaleString('en')}</p><p class="label">rows in the database</p>
        <div class="row">
          <form method="post" action="/click"><input name="note" placeholder="A note (optional)" maxlength="200"><button>Write a row</button></form>
          <form method="post" action="/many"><button class="alt">Write 1,000</button></form>
          <form method="post" action="/clear" onsubmit="return confirm('Delete every row?')"><button class="alt">Delete all</button></form>
        </div></section>
      <section class="card"><p class="label">Latest rows</p><ul>${list || '<li>No rows yet.</li>'}</ul></section>
      <p class="meta">${esc(v.v.split(' on ')[0])} · database size ${esc(v.size)}</p>`));
  } catch (e) {
    res.status(500).send(page(`<p class="err">Database error: ${esc(e.message)}</p>`));
  }
});

app.post('/click', async (req, res) => {
  await pool.query('INSERT INTO clicks (note) VALUES ($1)', [String(req.body.note || 'Button pressed').slice(0, 200)]);
  res.redirect('/');
});
app.post('/many', async (_req, res) => {
  await pool.query("INSERT INTO clicks (note) SELECT 'Bulk row ' || g FROM generate_series(1, 1000) g");
  res.redirect('/');
});
app.post('/clear', async (_req, res) => {
  await pool.query('TRUNCATE clicks RESTART IDENTITY');
  res.redirect('/');
});
app.get('/health', (_req, res) => res.send('ok'));

function page(body) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>pg-clicks ${VERSION}</title>
<style>
:root{--bg:#0a0c0f;--card:#12161b;--line:#222831;--text:#e8eaed;--muted:#8b929c;--accent:#7c9cff}
*{box-sizing:border-box}body{font:15px/1.5 ui-sans-serif,system-ui,sans-serif;margin:0;background:var(--bg);color:var(--text)}
main{max-width:680px;margin:48px auto;padding:0 18px}
header{display:flex;align-items:center;gap:10px;margin-bottom:20px}h1{font-size:18px;margin:0}
.pill{font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;padding:3px 8px;border-radius:999px;background:rgba(124,156,255,.15);color:var(--accent)}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px;margin-bottom:14px}
.big{font-size:44px;font-weight:700;margin:0;font-variant-numeric:tabular-nums}.label{color:var(--muted);font-size:13px;margin:0 0 12px}
.row{display:flex;flex-wrap:wrap;gap:8px}input{flex:1;min-width:180px;padding:10px 12px;border-radius:9px;border:1px solid var(--line);background:#0d1014;color:inherit}
button{padding:10px 16px;border-radius:9px;border:0;background:var(--accent);color:#0a0c0f;font-weight:600;cursor:pointer}
button.alt{background:transparent;color:var(--text);border:1px solid var(--line)}form{display:contents}
ul{list-style:none;padding:0;margin:0}li{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid var(--line)}li:first-child{border-top:0}
li span{color:var(--muted);font-size:12px;white-space:nowrap}.meta{color:var(--muted);font-size:12px}.err{color:#ff7b7b}
</style></head><body><main><header><h1>Postgres write test</h1><span class="pill">${VERSION}</span></header>${body}</main></body></html>`;
}

const port = process.env.PORT || 3000;
(async () => {
  if (pool) {
    for (let i = 1; ; i++) {
      try { await setup(); break; } catch (e) {
        console.error(`Waiting for the database (${i}): ${e.message}`);
        if (i >= 10) break;
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }
  app.listen(port, () => console.log(`pg-clicks ${VERSION} listening on ${port}`));
})();
