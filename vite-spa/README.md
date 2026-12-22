# vite-spa

A Vite + React single-page app with no server of its own, for testing Symplax static sites.

- `npm run build` writes `dist/`; Symplax should publish it as a static site (SPA mode).
- Routes: `/`, `/about`, `/docs/getting-started`. Opening any of them directly must load the app.
- `/assets/*` files have hashed names and are cached for a year; `index.html` is never cached.
- Change `VERSION` in `src/main.jsx` between deploys to test rollback.
