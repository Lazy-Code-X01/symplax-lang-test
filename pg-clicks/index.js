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

const VERSION = 'v1';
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
    const list = rows.map((r) => `<li><b>#${r.id}</b> ${esc(r.note)} <span>${new Date(r.created_at).toISOString().replace('T', ' ').slice(0, 19)} UTC</span></li>`).join('');
    res.send(page(`
      <p class="big">${c.n} rows</p>
      <form method="post" action="/click"><input name="note" placeholder="A note (optional)" maxlength="200"><button>Write a row</button></form>
      <form method="post" action="/many"><button class="alt">Write 1,000 rows</button></form>
      <form method="post" action="/clear" onsubmit="return confirm('Delete every row?')"><button class="alt">Delete all rows</button></form>
      <ul>${list || '<li>No rows yet.</li>'}</ul>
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
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>pg-clicks</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 16px;background:#0b0d10;color:#e6e8eb}
h1{font-size:20px}.big{font-size:40px;font-weight:700;margin:8px 0}form{display:inline-block;margin:4px 6px 4px 0}
input{padding:8px;border-radius:6px;border:1px solid #333;background:#15181d;color:inherit}
button{padding:8px 14px;border-radius:6px;border:0;background:#3ecf8e;color:#000;font-weight:600;cursor:pointer}
button.alt{background:#262b33;color:#e6e8eb}ul{padding-left:18px}li span{color:#8a919c;font-size:12px;margin-left:6px}
.meta{color:#8a919c;font-size:12px}.err{color:#ff6b6b}</style></head><body><h1>Postgres write test (${VERSION})</h1>${body}</body></html>`;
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
