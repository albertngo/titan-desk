import "server-only";
import { parseAcceptance } from "@/lib/accept/plan";
import { listByIds } from "@/lib/airtable/client";
import { LINE, QUOTE, T, VERSION } from "@/lib/airtable/fields";
import { contractVersions, contractView, legacyContract, parseContract, type Contract } from "@/lib/contract/model";
import { parseCopy, type CustomerCopy } from "@/lib/send/copy";
import type { SourceNote } from "@/lib/instructions/model";
import { ids, str } from "./values";

/**
 * Reading the contract (2026-10-30): Quotes → Contract, or, on a quote accepted before that field
 * existed, the same contract worked out from Contract Version (its acceptance, or the change it is).
 * Reads only; the writes are in src/lib/accept/record.ts and src/lib/quotes/send.ts. Callers check
 * who is asking.
 */

export type LoadedContract = { contract: Contract; view: CustomerCopy; copies: Record<string, CustomerCopy> };

/** The quote's contract and its joined copy; null when there is none or a copy it points at can't be read. */
export async function loadContract(quoteRecordId: string): Promise<LoadedContract | null> {
  const q = (await listByIds(T.quotes, [quoteRecordId], [QUOTE.contract, QUOTE.contractVersion]))[0];
  if (!q) return null;
  let contract = parseContract(str(q.fields[QUOTE.contract]));
  const copies: Record<string, CustomerCopy> = {};
  if (!contract) {
    const versionId = ids(q.fields[QUOTE.contractVersion])[0];
    if (!versionId) return null;
    const v = (await listByIds(T.versions, [versionId], [VERSION.customerCopy, VERSION.acceptance]))[0];
    const copy = parseCopy(str(v?.fields[VERSION.customerCopy]));
    contract = legacyContract(versionId, copy, parseAcceptance(str(v?.fields[VERSION.acceptance])));
    if (!contract || !copy) return null;
    copies[versionId] = copy;
  }
  const missing = contractVersions(contract).filter((id) => !copies[id]);
  if (missing.length) {
    for (const v of await listByIds(T.versions, missing, [VERSION.customerCopy])) {
      const copy = parseCopy(str(v.fields[VERSION.customerCopy]));
      if (copy) copies[v.id] = copy;
    }
  }
  const view = contractView(contract, copies);
  return view ? { contract, view, copies } : null;
}

/**
 * The installer notes typed in the editor (Albert, 2026-12-10; vault
 * `05_decisions/2026-12-10-special-instructions-capture-then-review`) on the lines of the options the contract took, for
 * the Instructions tab and Project Week to show pre-filled. Staff only: never part of a copy. Reads only; a failed read
 * is no notes.
 */
export async function contractInstallerNotes(loaded: LoadedContract): Promise<SourceNote[]> {
  try {
    const optionIds = new Set(loaded.contract.items.map((i) => loaded.copies[i.versionId]?.options[i.index]?.ref).filter((r): r is string => Boolean(r)));
    if (!optionIds.size) return [];
    const versions = await listByIds(T.versions, contractVersions(loaded.contract), [VERSION.lines]);
    const lines = await listByIds(
      T.lines,
      versions.flatMap((v) => ids(v.fields[VERSION.lines])),
      [LINE.option, LINE.installerNote, LINE.section, LINE.description, LINE.descriptionOverride, LINE.stairWording, LINE.area],
    );
    const out: SourceNote[] = [];
    for (const r of lines) {
      const note = str(r.fields[LINE.installerNote])?.trim();
      if (!note || !optionIds.has(ids(r.fields[LINE.option])[0] ?? "")) continue;
      const wording = r.fields[LINE.stairWording];
      out.push({
        section: str(r.fields[LINE.section]),
        words: [str(r.fields[LINE.descriptionOverride]), str(r.fields[LINE.description]), Array.isArray(wording) ? str(wording[0]) : str(wording)].filter((w): w is string => Boolean(w?.trim())),
        area: str(r.fields[LINE.area]),
        note,
      });
    }
    return out;
  } catch (e) {
    console.error("contractInstallerNotes", e instanceof Error ? e.message.slice(0, 200) : typeof e);
    return [];
  }
}
