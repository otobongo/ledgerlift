# Migration review

A front end for reviewing and signing off an accounting migration: what arrived, the open questions,
where every number came from, and the hand-over to the tax advisor. One customer is one config folder.

## Run it

You need [Node](https://nodejs.org) 20.19 or newer (tested on 22). No account, key or database.

```
git clone https://github.com/otobongo/ledgerlift.git
cd ledgerlift
npm install && npm start
```

Open the address it prints, normally http://127.0.0.1:5173. Pick a person on the start page. Stop with Ctrl+C.

It starts on a scrubbed sample (35 invoices, 30 questions). No customer data is in this repository.

**With the full data** (your `engine-output/` folder). No file needs editing:

1. Stop the app (Ctrl+C) and delete the `.local/` folder if there is one, so answers given on the sample don't mix in.
2. Start it with the path to your folder, the one that holds `summary.json` and the other five files:

```
DATA_DIR="/Users/you/engine-output" npm start
```

On Windows (PowerShell, not tested): `$env:DATA_DIR="C:\Users\you\engine-output"; npm start`

It prints `Data: ... (DATA_DIR)`, so you can see which folder is in use. It also warns that answers go to the
local file: that is fine for trying it out. To go back to the sample, stop it, delete `.local/` and run `npm start`.

**The second customer**, same code and different settings:

```
CUSTOMER=brandt-voss npm start
```

**The tests:**

```
npm test
```

**To start over**, stop the app and delete the `.local/` folder.

## Documents

| Document | What |
|---|---|
| [Customer document](docs/customer-document.md) | Press release and FAQ, written before the build |
| [Design rationale](docs/design-rationale.md) | The journey, key screens, what was tried and rejected, a new customer's own version |
| [Agent log](docs/agent-log.md) | How agents were used, what they got wrong, transcripts in `docs/transcripts/` |
| [What we would measure](docs/what-we-would-measure.md) | How we would know it works after launch |
| [Left out](docs/left-out.md) | What is not here, and why |
| [Decisions](docs/decisions.md) | Every decision with its date and options |
| [New customer](docs/new-customer.md) | Set up the next customer through configuration |

## A new customer

The steps are in `docs/new-customer.md`. In short: copy `customers/brandt-voss/` to `customers/<new-id>/`, change `id`,
company, users, roles, thresholds, brand and `words` overrides, then `CUSTOMER=<new-id> npm start`. Try the second
example with `CUSTOMER=brandt-voss npm start`. Every user-facing word lives in
`customers/_base/words*.en.json` (all files merged; a key in two files stops start-up), overridable per customer under `words`. No code changes.

## More options

| Variable | What it does |
|---|---|
| `CUSTOMER=<id>` | Picks `customers/<id>/config.json`. The config is checked against `customers/config.schema.json` at start-up; an invalid one stops start-up and names the field. |
| `DATA_DIR=<folder>` | Reads the six engine files (`summary.json`, `invoices.json`, `bank_transactions.json`, `decisions.json`, `partners.json`, `accounts.json`) from this folder instead of the config's `data.path`. |

Optional, only to keep answers on full data apart for good: answers are saved by the local server to the file in the config's `answers.path` (default
`.local/answers-<customer>.json`, not committed). `{dataDir}` in that path is replaced by the data folder in
use, so answers for real data can live beside the data: `"answers": { "path": "{dataDir}/../answers-<customer>.json" }`.
Start-up warns when `DATA_DIR` is set but answers would still go to the local sample file.

The server redacts the data by the demo user's role (header `X-Demo-User`, resolved from config): masked
fields arrive masked, hidden fields are left out, and revealing one value is recorded in the answers file.

`npm run serve` builds first and serves on http://127.0.0.1:4173 (faster first load). `npm run typecheck` checks the types.
The server listens on 127.0.0.1 only and makes no calls outside this machine. If port 5173 is taken, the next free one is used.

## Layout

| Folder | What |
|---|---|
| `customers/` | Config schema, shared words, one folder per customer |
| `server/` | Config loader and the local API (mounted on the Vite dev server) |
| `src/domain/` | Pure TypeScript rules and calculations, tested against `fixtures/` |
| `src/app/` | Data layer (hooks), routes, shell |
| `src/screens/` | One file per screen. See `src/screens/README.md` |
| `fixtures/` | Scrubbed sample of the engine output (see `fixtures/README.md`) |
