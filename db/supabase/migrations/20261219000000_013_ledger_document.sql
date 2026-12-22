-- 013: Titan Ledger entity type `document` for bookkeeping decisions (Albert, 2026-12-19, by voice: "Yes";
-- vault 05_decisions/2026-12-19-bookkeeping-decisions-in-ledger). titan-agents' receipts run writes its
-- decisions on the supplier paper itself: filed, checked against its PO, matched to a project, PO received,
-- and Albert's own calls. A `document` is one supplier paper or bill (invoice, receipt, credit, deposit,
-- slip); its entity_id is the Notion page id of its Receipts or Cash purchases row. Never an amount: the
-- paper stays in Notion, the transaction in QuickBooks. Widening only: every row already accepted is still accepted.

alter table ledger.events drop constraint events_entity_type_check;
alter table ledger.events add constraint events_entity_type_check check (entity_type in (
  'customer', 'opportunity', 'quote', 'project', 'work_order', 'contractor',
  'supplier', 'price_list', 'sku', 'post', 'conversation',
  'campaign', 'bank_transaction', 'purchase_order', 'return', 'period_close',
  'task', 'person', 'document'));
