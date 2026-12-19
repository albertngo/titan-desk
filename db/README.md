# Database

Supabase project for titan-desk. Run the CLI from the repo root: `supabase --workdir db <cmd>`.
Without the CLI/Docker, `db/scripts/local-pg.sh {start,reset,test}` applies the same migration
and tests to a plain Postgres 16 (with `scripts/supabase_shim.sql` standing in for Supabase's
roles/schemas and `scripts/pgtap_shim.sql` for the pgTAP subset the tests use). pgTAP, real or
shim, goes in `extensions` with Supabase's search_path, as in CI: a test that switches to a role
without USAGE on `extensions` (e.g. `ledger_writer`) must grant it inside the test's transaction.

## Schemas

| Schema | Exposed by the Data API | Holds |
|---|---|---|
| `mirror` | **no** | `catalogue` (every Airtable field), `catalogue_images`, `catalogue_image_skips`, `catalogue_stage`, `sync_runs`, `sync_issues`, `sync_state`, `settings`, helper functions |
| `api` | **yes** | `catalogue_public`, `catalogue_staff`, `catalogue_facets`, `catalogue_browse`, `sync_status`, `design_dictionary`, `design_rules`, `search_public()`, `search_staff()`, `parse_query()`, `today()`, `search_log` |

| `ledger` | **no** | the Titan Ledger: `events` (append-only), `current_state` view (migration 011) |
| `ledger_api` | **yes**, to `ledger_writer` only | `append_event()`, `append_events()` (≤ 500 per call), `recent()`, `state()` — SECURITY INVOKER over `ledger` |

`public` is removed from the exposed schemas (dashboard → API settings; `config.toml` locally).
Why a separate `api` schema: grants are explicit and enumerable (test 001 lists every EXECUTE),
and the schema can be removed from the API entirely. Postgres grants EXECUTE on every new
function to PUBLIC by default and a per-schema `ALTER DEFAULT PRIVILEGES … REVOKE` cannot undo
that built-in default, so migration 001 revokes it per function (§12) and **any new function in
`api`/`mirror` needs the same explicit REVOKE** — test 001 fails otherwise.

## Roles

| Role | Gets |
|---|---|
| `anon` (public, website agent) | SELECT `api.catalogue_public`; EXECUTE `api.search_public`, `api.parse_query`, `api.today`; USAGE on `mirror` + EXECUTE on its pure helpers (`price_unit`, `variant_label`, `image_url`, `is_public`) because the views call them as the caller; no privilege on any `mirror` table; `statement_timeout = 3s` |
| `authenticated` (staff, M365) | the above (incl. the `mirror` helper access) + SELECT `catalogue_staff`, `catalogue_facets`, `catalogue_browse`, `sync_status`, `design_dictionary`, `design_rules`; EXECUTE `search_staff`, `search_staff_grouped`, `askbert_search`, `askbert_relax`; INSERT `search_log` (own uid only; no SELECT) |
| `sync_worker` (Python worker) | USAGE on `mirror`; SELECT/INSERT/UPDATE/DELETE on its tables; TRUNCATE on the stage. Created NOLOGIN; Albert runs `alter role sync_worker login password '…'` once in the SQL editor |
| `ledger_writer` (agents/apps writing the ledger) | USAGE on `ledger` + `ledger_api`; INSERT/SELECT `ledger.events`; SELECT `ledger.current_state`; EXECUTE the four `ledger_api` functions; nothing else. NOLOGIN, granted to `authenticator`. Cloud sessions reach it through PostgREST with a JWT whose `role` claim is `ledger_writer`; Albert may also `alter role ledger_writer login password '…'` for direct use from the Mac |
| `supabase_auth_admin` | EXECUTE `mirror.hook_restrict_signup` (Before User Created hook) |

## Tier table — the source of truth for the views and tests 006/007

**Public** (in `api.catalogue_public`, therefore also in `catalogue_staff`):
`sku, product_name, brand, collection, product_type, category, material_type, species, colour_tone, grade, layout_pattern, width_in, length, thickness_mm, wear_layer_mil, veneer_mm, veneer_cut_type, ac_rating, finish_type, install_profile, install_method, locking_system, underpad_included, underpad_type, iic_rating, stc_rating, tile_format, weight_per_piece_kg, certifications, retail_price, price_on_request, price_unit, promo_active, box_size_sf, pieces_per_box, stock_status, coming_soon, waterproof, pet_friendly, radiant_heat_compatible, traffic_rating, suitable_rooms, residential_warranty_yrs, commercial_warranty_yrs, undertone, tone_depth, texture, style, busyness, pairs_well_with, variants, images, hero, search_public`

**Staff only** (added in `api.catalogue_staff`):
`supplier, supplier_sku, cost, map_price, pallet_price, promo_cost, promo_end_date, volume_pricing_notes, last_price_update, price_last_changed_by, price_stale, promo_open_ended, boxes_per_skid, pieces_per_pallet, active, salesperson_notes, internal_notes, price_list_url, promo_list_url, rep_cost, rep_cost_end_date, rep_cost_note, rep_cost_active, style_tags_status, style_tags_evidence, airtable_url, search_staff, supplier_product_page` (+ `low_res` inside `images`/`hero`)

**System only** (base table, in neither view):
`airtable_record_id, airtable_created_at, airtable_modified_at, synced_at, lightspeed_id, ls_handle, variant_group, image_attachments`

**askBert** (the staff assistant) has no view or role of its own. It calls `api.askbert_search` / `api.askbert_relax` (migration 006, test `010_askbert.sql`) through PostgREST with the signed-in staff member's own session. They are SECURITY INVOKER over `api.catalogue_staff`, EXECUTE is granted to `authenticated` only, and anon is denied. So askBert sees exactly what staff see, cost included (Albert, 2026-09-28). A public assistant will need its own cost-free path.

**Not mirrored:** Airtable `Attachments`, `Attachment Summary`, `Price History Log` (legacy), `Price History Log v2`, the `/style-tag` review fields (`Style notes`, `Style questions`, `Style notes read`, `Style notes updated`, `Style review`) and the quoting links (`Rate Card`, `Quote Lines`).

What the boundary does and does not protect: cost, MAP, pallet/promo pricing, notes, supplier
SKUs and Lightspeed ids never leave the staff tier. **Supplier identity is derivable from
public data** (SKU format `CAT-SUPP-####`, Olympia/Biyork/Floordi/Triforest SKUs embed the
supplier code, brand often equals supplier). The tier protects pricing, not who supplies what.

## Business rules encoded in the views

| Rule | Implementation |
|---|---|
| Public row filter | `active AND stock_status IS DISTINCT FROM 'Discontinued'` (`mirror.is_public`) — Clearance stays public |
| Public `retail_price` | raw retail, `0 → NULL`; **no MAP floor** (decision 2026-09-26; MAP is staff-only) |
| `price_on_request` | retail NULL or 0 (STONE pieces by rule, oak treads awaiting markup) |
| `price_unit` | `piece` when `category = 'STONE'` or `product_type <> 'Flooring'`, else `sf` (heuristic; edit `mirror.price_unit`) |
| `promo_active` | strict: `promo_cost IS NOT NULL AND promo_end_date >= today` (Toronto); NULL end date → false; staff see `promo_open_ended` |
| `rep_cost_active` | staff only: `rep_cost IS NOT NULL AND (rep_cost_end_date IS NULL OR rep_cost_end_date >= today)`; NULL end date = ongoing (the opposite of promos, per the Airtable field description) |
| `price_stale` | `last_price_update IS NULL OR < today − 90` |
| `coming_soon` | `salesperson_notes` starts with "COMING SOON" (boolean only; notes stay staff-only) |
| `variants` | rows sharing `upper(ls_handle)`, self excluded; public view only shows public siblings; `variant_label` = grade, else size, else finish, else name |
| `pairs_well_with` | raw text split on `, ; newline`, joined on `sku`; unknown SKUs dropped; public view drops hidden targets |
| `images` / `hero` | non-deleted index rows ordered swatch → room → detail; URLs fully formed with `?v=encoder_version`; hero = first swatch, else first room scene; originals/master paths never exposed |
| `today()` | `(now() AT TIME ZONE 'America/Toronto')::date`, STABLE, granted to anon/authenticated |

## Search

`api.parse_query(q)` turns "6in click on promo under $4" into filters (width ±0.25", thickness
±0.5 mm, install profile, promo/clearance, waterproof/pet/radiant, category words, price bounds)
plus free text. Style words (light, warm, brushed, modern …) are **not** stripped: they match the
weight-D search segment (install/underpad/finish/width/thickness labels, category synonyms,
design fields, tone-depth words), which degrades gracefully while the design fields are sparse.

`search_staff` / `search_public`: two stages (rank + page on light columns, then join back for
the card projection). Predicates are all indexable — `@@` on the tsvector GIN, `<%`
(word similarity, threshold 0.45 set on the database and the API roles) on the product-name
trigram GIN, `ILIKE` on the SKU trigram GIN — so the planner uses a BitmapOr. Both functions are
`LANGUAGE sql STABLE`, no `STRICT`, no `SET search_path`, schema-qualified names: keep them that
way or they stop inlining. `lim` is capped at 50.

## Accepted advisor warnings

- **security_definer_view** on `api.catalogue_public` / `catalogue_staff`: intended. The views
  run with the owner's privileges so API roles never need grants on `mirror`. `security_barrier`
  is off because it blocks pushing `@@`/`<%`/`ILIKE` into the indexes; the only rows the public
  view hides are inactive/discontinued products whose columns are all public-tier anyway.
- **function_search_path_mutable** on `api.search_*`, `api.parse_query`, `api.today`, and the
  `mirror` helpers: adding `SET search_path` disables inlining. Names are schema-qualified instead.

## Dashboard queries (SQL editor)

```sql
-- issues from the latest run
select kind, count(*) from mirror.sync_issues where run_id = (select max(id) from mirror.sync_runs) group by 1 order by 2 desc;

-- promos with no end date (should be 0 after the July 2026 rule is applied everywhere)
select sku, product_name, promo_cost from mirror.catalogue where promo_cost is not null and promo_end_date is null;

-- MAP above retail (informational; MAP is not enforced)
select sku, supplier, retail_price, map_price from mirror.catalogue where map_price > retail_price order by supplier;

-- stale prices
select supplier, count(*) from api.catalogue_staff where price_stale group by 1 order by 2 desc;

-- coming soon
select sku, product_name from api.catalogue_staff where coming_soon;

-- products with no swatch photo (the "Needs swatch" to-do list)
select sku, product_name from api.catalogue_staff where active and hero is null;

-- storage footprint per bucket (the "when to upgrade" number: Supabase Free caps Storage at 1 GB).
-- The images workflow's "Storage size alert" step runs this for you on every run.
select * from mirror.storage_usage();

-- search latency p95 (client-measured)
select percentile_cont(0.95) within group (order by took_ms) from api.search_log where created_at > now() - interval '7 days';
```

## Browse counts (migration 007)

`api.catalogue_browse` (staff only, because `supplier` is staff-tier): one row per
(supplier, category) with `products` and `collections`, counted over the same rows and with the
same collection key as `search_staff_grouped`, so a tile's numbers equal the list it opens
(test 011). The home page groups categories into product types in `web/src/lib/browse.ts`
(Vinyl = LVP + LVT, Tile & stone = Tile / Stone + STONE).

## Design Dictionary + Design Rules (migration 002)

Two small Airtable tables Albert edits by hand, mirrored whole on every sync run
(`sync/titan_sync/design.py`; a fetch that returns nothing never wipes the copy). Staff-only
for now — the public website agent gets its own view when it is built.

| View | Rows | Columns withheld |
|---|---|---|
| `api.design_dictionary` | active phrases only | `notes` (internal) |
| `api.design_rules` | active Design rules **plus every Safety rule, whatever its Active box says** | `notes`, `active` |

Safety rules are enforced in code (`web/src/lib/design/safety.ts`, same keys as the table) and
never relaxed. An unticked Waterproof / Radiant box or a blank IIC counts as *not confirmed*:
the floor is held out of the picks and the page says how many were held back. Test: 009.

## Adding a column

1. New migration: add the column to `mirror.catalogue` (and to the views if it has a tier).
2. `platform-settings/airtable.json` + `sync/titan_sync/fields.py` (kind, tier) + `sync/schema_snapshot.json`.
3. Tests `006_view_columns.sql` (exact lists) and `007_tier_allowlist.sql` (tier lists) and this README.
4. `web/src/lib/db/types.ts`.

## Runbook bits

- **Rotate the sync password**: `alter role sync_worker login password '…'`; update the `DATABASE_URL` secret.
- **Sign-up domain list**: `update mirror.settings set value = 'titanflooring.ca' where key = 'allowed_email_domains'` (empty = not enforced here; the Azure tenant pin still applies).
- **Airtable link constants**: `mirror.settings` keys `airtable_base_id`, `airtable_table_id` feed `airtable_url`.
- **Re-encode images**: bump `ENCODER_VERSION` in `sync/titan_sync/images.py`; URLs change (`?v=`) so caches roll.
- **When to upgrade the Supabase plan**: the project starts on Free (decision 2026-09-26). The
  database stays tens of MB; Storage is what grows (WebP variants only since 2026-10-31,
  about 110 KB per photo). The images workflow's Storage size alert fails at 80% of the plan;
  move to Pro then, or earlier if the sync stops for a week and the project is paused for
  inactivity.

## 30-minute sync clock (Supabase Cron → app → GitHub)

GitHub's `schedule` trigger is best-effort and on this repo fires every 2–3 hours, not every 30
minutes. A Supabase Cron job is the reliable clock: every 30 minutes it POSTs to the app's
`/api/sync/trigger` with the `x-sync-secret` header; the app (which holds `GITHUB_DISPATCH_TOKEN`
in Vercel) fires the `repository_dispatch` that runs `sync-incremental.yml`. The database only
holds `SYNC_TRIGGER_SECRET`, which can start a sync and nothing else; the GitHub token never
leaves Vercel. The GitHub schedule stays as a fallback (the `sync` concurrency group and the
idempotent merge make an extra run harmless). When the Vercel project moves to Pro, replace this
job with a Vercel Cron and `select cron.unschedule('titan-desk-sync');`.

One-time setup (not a migration: the plain-Postgres test harness has no pg_cron/pg_net):

1. Vercel → Settings → Environment Variables: `SYNC_TRIGGER_SECRET` = a long random
   letters-and-digits string; redeploy.
2. Supabase → Database → Extensions: enable `pg_cron` and `pg_net`.
3. SQL editor (same secret value as step 1; replace the app URL if it changes):

```sql
select vault.create_secret('<SYNC_TRIGGER_SECRET value>', 'sync_trigger_secret');

select cron.schedule(
  'titan-desk-sync',
  '*/30 * * * *',
  $job$
  select net.http_post(
    url     := 'https://titan-desk-vc.vercel.app/api/sync/trigger',
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_trigger_secret')
    ),
    body    := '{}'::jsonb
  );
  $job$
);
```

Check it: `select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;`
and `select status_code, content from net._http_response order by created desc limit 5;` (202 = queued).
Rotate the secret: `select vault.update_secret((select id from vault.secrets where name = 'sync_trigger_secret'), '<new>');`
and update the Vercel variable to match.

## Titan Ledger (migration 011, phase 1)

One shared, append-only record of what every agent and app decided or did, per entity
(vault `05_decisions/2026-11-13-titan-ledger.md`). The vault holds the rules; the ledger
holds what already happened to this customer, SKU or price list. **Phase 1: nothing may
make a decision from it.** The writer and CLI live in titan-agents (`scripts/ledger.py`,
`contracts/ledger-schema.md`).

- `ledger.events` refuses UPDATE, DELETE and TRUNCATE by trigger, for every role. A
  correction is a new row. `idempotency_key` is unique; `append_event` returns
  `duplicate` instead of failing on a repeat.
- **Outcomes** (2026-11-24): whether a decision worked is its own later row, with
  `outcome_of` = the decision's id and `outcome` = `worked` | `did_not_work` | `mixed` |
  `unknown`. Never an edit to the decision.
- Entity types now include `campaign`, `bank_transaction`, `purchase_order`, `return` and
  `period_close`; sources include `qbo`, `meta`, `whatsapp`. A product is a `sku`.
- **Staff activity** (migration 012, 2026-12-12; vault
  `05_decisions/2026-12-12-staff-activity-ledger-ingest`): entity types `task` and `person`
  (a daily count per person, id = their slug, never an email); sources `companycam` and `outlook`.
  Written by titan-agents' `/daily-ingest` (`ledger.py staff`).
- **Bookkeeping decisions** (migration 013, 2026-12-19; vault
  `05_decisions/2026-12-19-bookkeeping-decisions-in-ledger`): entity type `document`, one supplier
  paper or bill, id = its Notion Receipts / Cash purchases page id. Written by titan-agents'
  `/receipts-archive` (`books_ledger.py` → `ledger.py append`). Decisions only, never amounts.
- `ledger.current_state`: latest **executed** row per (source, type, id, `state_key`);
  a later row with a null `state_value` clears it; an expired `valid_until` drops it.
- Database-side guards: `reason` ≤ 280 chars, `payload` an object ≤ 2 KB, enumerated
  `actor_kind` / `entity_type` / `entity_source` / `result` / `sensitivity`. The phone,
  email and free-text guard is in `ledger.py`, before anything is sent.
- Why PostgREST and not a connection string: CCR cloud sessions reach Supabase over HTTPS
  only (raw 5432/6543 is refused, checked 2026-11-16), and `/ghl-triage` and `/catalog-sync`
  run there. `ledger_api` is the only thing exposed; the table schema is not.

One-time setup (Albert): add `ledger_api` to Dashboard → API → Exposed schemas; mint a
long-lived JWT `{"role": "ledger_writer"}` signed with the project JWT secret (it is the
`LEDGER_API_KEY` in titan-agents' `.env.example`).

```sql
-- the last 20 events on one entity
select occurred_at, actor, event_type, result, reason from ledger.events
 where entity_source = 'ghl' and entity_id = '<id>' order by occurred_at desc limit 20;
-- what is held / snoozed right now
select * from ledger.current_state order by occurred_at desc;
```
