import { resourceMetadata } from "@/lib/mcp/oauth";

/** /.well-known/oauth-protected-resource (rewritten here in next.config.ts): where the connector signs in. */
export const GET = () => resourceMetadata();
