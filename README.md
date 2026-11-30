# Migration review

A front end for reviewing and signing off an accounting migration: what arrived, the open questions,
where every number came from, and the hand-over to the tax advisor. One customer is one config folder.

## Run it

Needs [Node](https://nodejs.org) 20.19 or newer (tested on 22) and npm. From a clone or an unpacked download, in the project folder:

```
npm install && npm start
```

No account, key, database or other setup is needed. Everything the app uses is in the repository or comes from npm.
If port 5173 is taken, the next free one is used: open the address it prints. Stop with Ctrl+C.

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

On Windows (PowerShell, not tested) set options first: `$env:CUSTOMER="brandt-voss"; npm start`.

To start over on the sample, stop the app and delete `.local/`.

## A new customer

The steps are in `docs/new-customer.md`. In short: copy `customers/brandt-voss/` to `customers/<new-id>/`, change `id`,
company, users, roles, thresholds, brand and `words` overrides, then `CUSTOMER=<new-id> npm start`. Try the second
example with `CUSTOMER=brandt-voss npm start`. Every user-facing word lives in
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
