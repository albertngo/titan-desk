import { redirect } from "next/navigation";
import { requireQuoter } from "@/lib/auth";
import { quoteHref } from "@/lib/quotes/screen";

export const dynamic = "force-dynamic";

/**
 * One screen for a quote (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-one-screen`): the editor opens at
 * `/q/<id>` itself. This address stays for the links already made to it (Follow up, Make a change, Put on contract, the
 * site sheets, +C/O, bookmarks) and forwards with the option, swap or copy they asked for. Its server actions stay in
 * `./actions.ts`.
 */
export default async function EditQuotePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireQuoter();
  const { id } = await params;
  redirect(quoteHref(id, await searchParams));
}
