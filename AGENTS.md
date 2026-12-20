# AGENTS.md

Nuxt 4 + Nitro + Drizzle (Neon Postgres) on Vercel. Details: README, DEPLOYMENT.md, `specs/`, `.specify/memory/constitution.md`.

- **YAGNI:** build only what the task needs. No options, abstractions or features "for later".
- Changing behavior means adding a test. Never disable tests.
- Max. 300 lines per file, no layer folders or repository pattern.
- The server validates everything: `requireRole`, `assertCsrf`, Zod schemas from `server/lib/contracts/`; money in cents.
- Every API route is listed in `server/api-access.ts` with who may call it. A new route or a changed role check updates that list in the same PR; check access before reading the body where the route allows it.
- Schema changes only in `server/db/schema*.ts`, then `pnpm db:generate`; never write migrations by hand.
- Never edit a migration that is on `main`; add a new one. A new migration with DROP TABLE/COLUMN/TYPE, TRUNCATE, DELETE FROM or RENAME needs a line `-- allowed: <reason>` (`pnpm check:migrations`).
- Never drop or rename a column/table in the same release that stops using it: production migrates while the old version still serves, and a Vercel rollback keeps the new schema. First ship code that no longer uses it, drop it in a later release.
- UI text goes through i18n. `en.json` is the master and default locale; keep `de.json` in sync.
- Never skip, `.only`, loosen or delete a test to get CI green; fix the code or say in the PR why the test was wrong.
- No real personal data in the repo, tests or logs. No new dependency without a reason in the PR.
- Before opening a PR: `pnpm lint && pnpm lint:layers && pnpm typecheck && pnpm test && pnpm check:migrations`. UI or flow changes: also the Playwright smokes (`pnpm test:e2e`), API changes: `pnpm test:access`; both need the running app (`bash scripts/screenshots-env.sh`).
- Docs, PRs, code and comments are all written in English.
- Fill in the PR template. "Try it in two minutes" is for a human on the Vercel preview, not a list of commands.

## Risk areas

Mistakes here cost money, data or access. CI labels PRs that touch them and lists the files for a human read (`.github/risk-areas.json`); keep these changes small and separate from UI work, and test them closely.

- **Sign-in and roles:** `server/middleware/`, `server/lib/{auth,rbac,csrf,passkeys,guest-session,staff-join,table-key}.ts`, `server/api/auth/`, `server/api-access.ts`
- **Money:** `server/lib/{money,line-total,pricing,price-rules,payment-*,cash-sessions,order-create,reports*}.ts`, `server/api/{payments,cash,orders,order-items,deposit-returns}/`
- **Database:** `server/db/`, `scripts/migrate.ts`
- **Guardrails:** `.github/`, this file, `CLAUDE.md`, test and lint config, `scripts/check-*.mjs`
