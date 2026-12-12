import { authorize } from "@/lib/mcp/oauth";

/** The Claude connector's sign-in starts here (2026-12-12): on to the app's own Microsoft sign-in. */
export const GET = (req: Request) => authorize(req);
