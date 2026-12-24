# Breakroom

The hidden games zone at breakroom.radii-office.com: a cozy office break room with a few hand-made browser games.

- **The Last Brain Cell** (`/tlbc/`): an idle game about thinking very hard. Saves follow your Phosphor account.
- **DEAD CIRCUIT** (`/deadcircuit/`): a 3D third-person action platformer in a dying factory. Best on a computer with a keyboard. Its four save files follow your Phosphor account too (`public/deadcircuit/cloud.js`).

Sign in with Phosphor works the same way as in Mango. The Worker (`src/worker.js`) handles sign-in, saves (D1) and security headers, and serves the pages in `public/`.

Deploy: `wrangler deploy`.

Licensed under the Unlicense, or CC0 if you prefer (see `UNLICENSE` and `CC0/`).
