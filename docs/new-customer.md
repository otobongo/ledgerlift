# Adding a customer

A new customer is a new folder. No code is copied and none changes.

1. **Copy a folder.** `cp -r customers/brandt-voss customers/<new-id>`. The id is lower-case letters, digits and dashes, and must equal the folder name.
2. **Edit `customers/<new-id>/config.json`.** These keys are the whole difference between two customers:
   - `id`, `company.name`, `company.shortName`.
   - `locale`: `numberLocale` and `dateLocale` (for example `de-DE` gives `EUR 1.234,50`), `timeZone`.
   - `users` and `roles`: who can sign in in the demo, what each role is called (`label`), its sentence on the start page (`purpose`), which screens it sees, what it may do (`capabilities`), and which personal fields it sees (`fields`: `show`, `mask` or `hide`).
   - `thresholds`: the review line, the confidence bands, the bulk-accept limit and the amount above which the managing director sees a question.
   - `rules.changesVat`: the question types that can change VAT. `ranking`: how the question list is ordered.
   - `brand.primary`: the main colour. Under 4.5:1 contrast on white it falls back to stone-900 with a warning at start-up.
   - `words`: any word or sentence from `customers/_base/words*.en.json`, overridden by the same key (for example `recordKinds.customer` to `Clients`). Leave a key out and the base word is used.
3. **Point the data path.** Set `data.path` to the folder with the six engine files (or set `DATA_DIR`). Set `answers.path` so this customer's answers file is kept apart, for example `.local/answers-<new-id>.json`.
4. **Run it.** `CUSTOMER=<new-id> npm start`. A wrong field stops start-up with the field named. To make it the default, put the id in `customers/default.json`.

The schema is `customers/config.schema.json`. `tests/screens/s5-s9/second-customer.test.tsx` shows a second customer loading and rendering with its own words.
