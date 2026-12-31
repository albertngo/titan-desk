"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createEarlyProjectAction } from "@/app/q/[id]/actions";

export const NOTION_PROJECT_ASK = "Make this quote's Notion project now? The quote is not accepted by this and the customer hears nothing. The project is marked Not accepted yet.";

/** Create Notion project on a phone's Job card (Albert, 2026-12-30), beside Create CompanyCam + folder. A computer has it in the ⋯ menu. */
export function NotionProjectButton({ versionId }: { versionId: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [said, setSaid] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <>
      <button
        type="button"
        className="btn"
        disabled={busy || said?.ok === true}
        onClick={() => {
          if (!window.confirm(NOTION_PROJECT_ASK)) return;
          setSaid(null);
          start(async () => {
            const r = await createEarlyProjectAction(versionId).catch(() => ({ ok: false, message: "That didn't go through. Try again in a moment." }));
            setSaid(r);
            if (r.ok) router.refresh();
          });
        }}
      >
        {busy ? "Making…" : said?.ok ? "Notion project linked" : "Create Notion project"}
      </button>
      {said && <p className={said.ok ? "note jf-note" : "note jf-note bad"} role="status">{said.message}</p>}
    </>
  );
}
