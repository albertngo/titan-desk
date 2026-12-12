-- 012: Titan Ledger entity types and sources for staff activity (Albert, 2026-12-12; vault
-- 05_decisions/2026-12-12-staff-activity-ledger-ingest). titan-agents' /daily-ingest records what each Staff
-- Roles person did yesterday. New entity types: `task` (a Notion Tactical Task or a GHL task) and `person`
-- (one daily count per person, entity_id = their slug, never an email). New sources, used by the later stages:
-- `companycam` and `outlook`. Widening only: every row already accepted is still accepted.

alter table ledger.events drop constraint events_entity_type_check;
alter table ledger.events add constraint events_entity_type_check check (entity_type in (
  'customer', 'opportunity', 'quote', 'project', 'work_order', 'contractor',
  'supplier', 'price_list', 'sku', 'post', 'conversation',
  'campaign', 'bank_transaction', 'purchase_order', 'return', 'period_close',
  'task', 'person'));

alter table ledger.events drop constraint events_entity_source_check;
alter table ledger.events add constraint events_entity_source_check check (entity_source in (
  'ghl', 'airtable', 'notion', 'lightspeed', 'metricool', 'qbo', 'meta', 'whatsapp',
  'companycam', 'outlook'));
