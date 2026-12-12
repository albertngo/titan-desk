import { serverMetadata } from "@/lib/mcp/oauth";

/** /.well-known/oauth-authorization-server (rewritten here in next.config.ts): the Claude connector's sign-in addresses. */
export const GET = () => serverMetadata();
