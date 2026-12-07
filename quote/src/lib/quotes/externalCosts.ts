import "server-only";
import { listByIds } from "@/lib/airtable/client";
import { QUOTE, T } from "@/lib/airtable/fields";
import { requireQuoter } from "@/lib/auth";
import { str } from "./values";
import { contractVersions } from "@/lib/contract/model";
import { wantedExternal, type WantedExternal } from "@/lib/costs/external";
import { syncExternalLines, type ExternalSync } from "@/lib/notion/projectCosts";
import { loadContract } from "./contract";
import { getQuote } from "./load";
import type { Quote, QuoteLine, QuoteOption } from "./types";

/**
 * Materials bought outside Lightspeed into Notion Project Costs (Albert, 2026-12-02; vault
 * 05_decisions/2026-12-02-quote-change-kind-and-bought-fields). Rules: src/lib/costs/external.ts; writes:
 * `syncExternalLines()` in src/lib/notion/projectCosts.ts. Run when a won quote first has its Notion project
 * (src/lib/quotes/refresh.ts), when a change is sent (src/lib/quotes/send.ts), and from the Changes panel.
 */

type ContractOption = { name: string; lines: QuoteLine[] };


const words = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** The options of a sent change, as the project now stands. */
export const changeOptions = (q: Quote): ContractOption[] => q.options.filter((o) => !o.notOffered).map((o) => ({ name: o.name, lines: o.lines }));

/**
 * The contract's options as they stand, read only: the same gathering Make a change does (`makeChange()` in save.ts),
 * included lines and the add-ons the customer took. Callers check who is asking (getQuote does). `known` must come from
 * getQuote too.
 */
export async function contractOptions(quoteRecordId: string, known: Quote[] = []): Promise<QuoteOption[]> {
  await requireQuoter();
  const loaded = await loadContract(quoteRecordId);
  if (!loaded) return [];
  const { contract } = loaded;
  // A version the caller has already loaded (the quote being opened) isn't read again.
  const sources = new Map<string, Quote | null>();
  for (const id of contractVersions(contract)) sources.set(id, known.find((q) => q.id === id) ?? (await getQuote(id)));
  const took = new Set(contract.items.flatMap((i) => i.addOns).map((a) => words(a.description)));
  const kept = (o: QuoteOption): QuoteOption => ({ ...o, lines: o.lines.filter((l) => l.include || took.has(words(l.description))).map((l) => ({ ...l, include: true })) });
  return contract.items.flatMap((it) => {
    const v = sources.get(it.versionId);
    if (!v) return [];
    const offered = v.options.filter((o) => !o.notOffered);
    if (it.via === "change" && offered.length > 1) return offered.map(kept);
    const o = it.ref ? v.options.find((x) => x.id === it.ref) : v.options.length === 1 ? v.options[0] : undefined;
    return o ? [kept(o)] : [];
  });
}

export const externalFor = (options: ContractOption[]): WantedExternal[] => wantedExternal(options);

/** Push one contract's outside materials to Notion. Never throws; the answer says what happened. */
export function pushExternal(x: { quoteRecordId: string; projectUrl: string | null; ref: string | null; wanted: WantedExternal[]; occasion: string }): Promise<ExternalSync> {
  return syncExternalLines(x).catch((e) => ({ ok: false as const, message: e instanceof Error ? e.message.slice(0, 200) : "error" }));
}

/**
 * From the Changes panel: bring one won project's outside materials up to date in Project Costs now (a job won before
 * 2026-12-02, or after a Bought switch was changed). The same plan as the automatic runs, so running it twice does nothing.
 */
export async function externalNow(quoteRecordId: string): Promise<ExternalSync> {
  await requireQuoter();
  if (!/^rec[A-Za-z0-9]{14}$/.test(quoteRecordId)) return { ok: false, message: "No quote." };
  const q = (await listByIds(T.quotes, [quoteRecordId], [QUOTE.notionProjectUrl, QUOTE.projectNumber, QUOTE.quoteNumber]))[0];
  const projectUrl = str(q?.fields[QUOTE.notionProjectUrl]);
  if (!projectUrl) return { ok: false, message: "This quote has no Notion project yet." };
  const options = await contractOptions(quoteRecordId);
  if (!options.length) return { ok: false, message: "This quote has no contract to read." };
  return pushExternal({ quoteRecordId, projectUrl, ref: str(q?.fields[QUOTE.projectNumber]) ?? str(q?.fields[QUOTE.quoteNumber]), wanted: externalFor(options), occasion: "updated from the Changes panel" });
}
