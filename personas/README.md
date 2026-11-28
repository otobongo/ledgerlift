# The team

Four role agents, each defined in `.claude/agents/` and each working on its own, from the brief and the data only. None of them reads the others' files unless the orchestrator hands them over on purpose.

| Role | Agent | Who they are (details marked "assumed" are invented) | Their file |
|---|---|---|---|
| Finance lead | `finance-lead` | Katrin Behrens (assumed). Runs the migration. Knows the business, not an accountant, works in Excel. Needs to stand behind every number. | [finance-lead.md](finance-lead.md) |
| Tax advisor | `tax-advisor` | Henrike Albers (assumed), Steuerberaterin with a small firm. External, sceptical, checks the books before the first VAT return and traces every figure to its source. | [tax-advisor.md](tax-advisor.md) |
| Managing director | `managing-director` | Geschäftsführer, unnamed. Came up through sales and purchasing (assumed). Wants "did it work, yes, no or not yet" and only the decisions that are theirs. | [managing-director.md](managing-director.md) |
| Product manager | `product-manager` | On the product side. Defines the problem, needs, scope, success metrics and the expected result. | [product-manager.md](product-manager.md) |

Round 1 (2026-11-27): each role introduced itself before any data arrived. Model: Opus 5.5 at high effort.
