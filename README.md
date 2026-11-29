# Migration review

A front end for reviewing and signing off an accounting migration: what arrived, the open questions,
where every number came from, and the hand-over to the tax advisor. One customer is one config folder.

## Run it

Needs Node 20.19 or newer.

```
npm install && npm start
```

Opens on http://127.0.0.1:5173 with the default customer (`customers/default.json`) and the scrubbed
sample data in `fixtures/`. The server listens on 127.0.0.1 only and makes no calls outside this machine.

For the built bundle with the same local API (faster first load, as for a recording): `npm run serve` builds,
then serves on http://127.0.0.1:4173. It takes the same `CUSTOMER` and `DATA_DIR` options.

```
npm test          # all tests (domain logic, local server, config, shell), against fixtures/ only
npm run typecheck # TypeScript, strict
```

## Options

| Variable | What it does |
|---|---|
| `CUSTOMER=<id>` | Picks `customers/<id>/config.json`. The config is checked against `customers/config.schema.json` at start-up; an invalid one stops start-up and names the field. |
| `DATA_DIR=<folder>` | Reads the six engine files (`summary.json`, `invoices.json`, `bank_transactions.json`, `decisions.json`, `partners.json`, `accounts.json`) from this folder instead of the config's `data.path`. |

**Full data:** the repository holds no customer data, only the scrubbed sample in `fixtures/`. To run against the full
set, point `DATA_DIR` at your own `engine-output/` folder, outside this repository:
`CUSTOMER=nordlicht DATA_DIR=/path/to/engine-output npm start`.

Answers are saved by the local server to the file in the config's `answers.path` (default
`.local/answers-<customer>.json`, not committed). `{dataDir}` in that path is replaced by the data folder in
use, so answers for real data can live beside the data: `"answers": { "path": "{dataDir}/../answers-<customer>.json" }`.
Start-up warns when `DATA_DIR` is set but answers would still go to the local sample file.

The server redacts the data by the demo user's role (header `X-Demo-User`, resolved from config): masked
fields arrive masked, hidden fields are left out, and revealing one value is recorded in the answers file.

## A new customer

Copy `customers/nordlicht/` to `customers/<new-id>/`, change `id`, company, users, roles, thresholds,
brand and `words` overrides, then `CUSTOMER=<new-id> npm start`. Every user-facing word lives in
`customers/_base/words*.en.json` (all files merged; a key in two files stops start-up), overridable per customer under `words`. No code changes.

## Layout

| Folder | What |
|---|---|
| `customers/` | Config schema, shared words, one folder per customer |
| `server/` | Config loader and the local API (mounted on the Vite dev server) |
| `src/domain/` | Pure TypeScript rules and calculations, tested against `fixtures/` |
| `src/app/` | Data layer (hooks), routes, shell |
| `src/screens/` | One file per screen. See `src/screens/README.md` |
| `fixtures/` | Scrubbed sample of the engine output (see `fixtures/README.md`) |
