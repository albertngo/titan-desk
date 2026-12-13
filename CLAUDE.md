# titan-desk — rules for agents and humans

titan-desk is a **read-only mirror** of the Bert Airtable base for Titan Flooring staff.
Data flows one way: Airtable → Postgres (Supabase) → this app. Nothing here imports code
from `titan-agents`.

**Apps in this repo** — one repo, one deployment per audience (Albert, 2026-10-11):

| Folder | App | Who | Writes to Airtable |
|---|---|---|---|
| `web/` | the desk: catalogue search, staff askBert | staff (Microsoft sign-in) | never |
| `quote/` | quoting | named quoters only (`QUOTE_ALLOWED_EMAILS`) | quote tables only, from one file — see `quote/CLAUDE.md` |
| `quote/` (`QUOTE_MODE=customer`) | a customer's sent quote, `/c/<token>` | anyone holding the link | never: read-only token, and the client refuses (2026-10-15) |
| (later) | public askBert on the website | anyone | never; its own deployment holding no write secret |

Each app is its own Vercel project with its own secrets. A public app never shares a
deployment with a write token.

## Hard rules

1. **Never write to Airtable — outside `quote/`.** The sync worker's PAT is created
   read-only (`data.records:read` + `schema.bases:read`). Do not add write scopes, and do
   not add code paths that call Airtable create/update/delete endpoints in `web/`, `sync/`
   or `db/`. The single exception (Albert, 2026-10-11) is `quote/src/lib/airtable/client.ts`,
   which may write to the four quote tables only, with its own token, under `quote/CLAUDE.md`
   and its boundary test. Its first writes (creating a quote and its version 1, and saving the editor) shipped 2026-10-14.
2. **The web app reads views only.** `web/src/lib/db/queries.ts` is the only place that
   talks to the database, and it knows exactly these objects in schema `api`:
   `catalogue_staff`, `search_staff`, `search_staff_grouped`, `catalogue_facets`, `catalogue_browse`, `sync_status`, `design_dictionary`,
   `design_rules`, and an INSERT
   into `search_log`. Never query schema `mirror` from the app.
   The askBert assistant (`web/agents/askbert`) has one read-only tool that calls
   `api.askbert_search` / `api.askbert_relax` through PostgREST with the signed-in staff
   member's own session (never a service key, never a separate login). Staff see all data,
   cost included, by decision (2026-09-28); never expose these functions to anon, never add a
   write tool, and never build SQL text from model input.
3. **The public/staff boundary lives in the database.** Adding a column to a view is a
   security decision: update the tier table in `db/README.md`, the view, and tests
   `006_view_columns.sql` + `007_tier_allowlist.sql` together.
4. **No secrets in the repo.** `.env.example` lists variable names only.
   `platform-settings/airtable.json` holds Airtable IDs (not secrets) and is the single
   source for field IDs used by `sync/titan_sync/fields.py`.
5. **Migrations are append-only.** Never edit a migration that has been applied to prod;
   add a new one.
6. **Never chain `.select()` on the `search_log` insert.** There is no SELECT grant;
   supabase-js defaults to `return=minimal`.
7. **Search functions stay inlinable.** No `STRICT`, no `SET search_path`, single SELECT,
   schema-qualified names (`extensions.word_similarity`, `OPERATOR(extensions.<%)`).
8. **Report a bug is the one Notion write (Albert, 2026-10-28).** Both staff apps have a header
   button that makes Albert a Tactical Task ("BUG FIX: Desk App (Quotes|Catalogue) …") with the
   screenshots on the page. `src/lib/bug/notion.ts` in each app is the only file that talks to
   Notion or reads `NOTION_BUG_TOKEN`, a Notion internal integration shared with the Tactical Tasks
   List alone, set on the two staff deployments and never the customer one. It creates tasks and
   uploads images, nothing else. `src/lib/bug/report.ts` and `shrink.ts` are copies in both apps;
   `quote/tests/bug.test.ts` fails if they drift, and `web/tests/bug.test.ts` guards the desk's side.

9. **Every build says what it puts in the Titan Ledger (Albert, 2026-12-12: "yes add the rule, start with the
   quote app").** A build that writes to an app, or makes or carries out a decision, either adds its ledger event
   types or its plan says why not, and Albert is asked either way. Prefer a daily read of the app's own history
   (the Quotes App's Edit Log is read by titan-agents' staff-activity ingest) over a live write. The rule's full
   text is titan-agents `contracts/ledger-schema.md` § Every new writer; vault
   `05_decisions/2026-12-12-ledger-rule-every-build`.

10. **Every scheduled job runs on Vercel's cron, never GitHub Actions' `schedule:` (Albert, 2026-12-13: "since github is
   unreliable. Lets use vercel to make those scheduled items then for all features now and in the future").** GitHub
   dropped and delayed scheduled runs. An app job is a `quote/vercel.json` cron calling a GET behind `cronOk()`
   (`CRON_SECRET`). A job that needs a GitHub runner is started by a Vercel cron through GitHub's `workflow_dispatch`.
   A workflow keeps only its manual Run button. Still on GitHub's schedule until Albert makes the dispatch token:
   `schema-drift.yml`, `sync-full.yml`, `sync-incremental.yml`. Vault `05_decisions/2026-12-13-vercel-cron-for-all-schedules`
   and `05_decisions/2026-12-13-vercel-cron-app-jobs-first`.

## Layout

- `db/` — Supabase project (`supabase --workdir db`): migrations, seed, pgTAP tests.
  `db/scripts/local-pg.sh` runs the same migration and tests on a plain Postgres 16 with
  role/extension shims when the Supabase CLI is unavailable.
- `sync/` — Python worker (`python -m titan_sync.run --mode incremental|full|images|purge`).
- `web/` — Next.js 16 App Router PWA. `web/src/lib/design/` is the Help me choose logic (pure,
  tested in `web/tests/design.test.ts`); safety rules there are fixed in code and never relaxed.
- `quote/` — the quoting app (Next.js 16), its own Vercel project. Rules: `quote/CLAUDE.md`.
- `platform-settings/` — Airtable base/table/field IDs.
- `.claude/skills/` — vendored design skills for UI work (taste-skill plus 74 DESIGN.md
  references). For any screen or component work in `web/` or `quote/`, load
  `design-taste-frontend` (new) or `redesign-existing-projects` (existing) and pick one to
  three references from `design-md-references`. Borrow structure, never another brand.
  For phone-first screens, also load `mobile-app-ui-design`.
  Index and update notes: `.claude/skills/README.md`.
- `.github/workflows/` — CI, scheduled syncs, migrations, schema-drift check.

## Local commands

```
make db-start      # local Postgres harness (or `supabase --workdir db start` when available)
make db-reset      # apply migration + seed
make db-test       # pgTAP tests
make sync-test     # pytest for the worker
make web-dev       # next dev (needs npm access)
```

## Second brain: titan-vault

Titan's decisions, analyses and platform knowledge live in the Obsidian vault
(`albertngo/titan-vault`, default branch `main-vault`). This repo holds the code; the vault
holds why things are the way they are. The rules for writing it are the vault's
`CONVENTIONS.md`, section "Capture from work sessions". That section is canonical and this
one only points at it (Albert, 2026-10-27).

- **Load it** before designing a build, and whenever one of the things below happens. If a
  `titan-vault` checkout is already in the session, use it (`git pull` on `main-vault`).
  Otherwise `add_repo` (`albertngo/titan-vault`, `access: "push"`), `git clone --depth 1
  <clone_url> /workspace/titan-vault`, then `register_repo_root`.
- **Read before you build.** Before proposing a new build or a significant change, read
  `04_goals/`, recent `05_decisions/` and `09_analyses/`, and the notes on whatever the build
  touches. Name the notes that shaped the suggestion, and say where it would contradict a
  recorded decision.
- **Capture as it happens**, not at the end: a decision Albert makes or changes goes to
  `05_decisions/`, an analysis with findings worth keeping to `09_analyses/`, a platform
  quirk, trap or ID to `06_platforms/`. Decisions are written straight away, hands-free,
  to `/tmp/vault` (CONVENTIONS v2.3, see `.claude/CLAUDE.md`); draft and show the rest, and
  write them when he says yes.
- **A vault note this repo cites must exist.** If a comment, doc or commit here points at a
  vault note, write that note in the same session.
- **Land it on `main-vault`.** A vault commit left on a session branch never reaches
  Obsidian or a later session. If the session can push only its own branch, open a PR into
  `main-vault` and say so in the final reply.
- **Run `/wrap-up` before you finish** any session that built, decided or analysed
  something. It lists what this session hasn't captured yet and drafts it.
- **Here:** quote-app behaviour (what a customer sees, pricing, sending) and anything that
  changes what staff or the public can see in the catalogue are decisions. Record them in
  the vault as well as in `db/README.md` or `quote/CLAUDE.md`.
