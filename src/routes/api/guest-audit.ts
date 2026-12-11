import { createFileRoute } from "@tanstack/react-router";
import { handleWebGuestAuditRequest } from "@/server/auth/web-guest";

// Unauthenticated by design: the home page's free site audit, which signs the
// visitor in as a guest (src/server/auth/web-guest.ts). Hosted only.
export const Route = createFileRoute("/api/guest-audit")({
  server: {
    handlers: {
      POST: ({ request }: { request: Request }) =>
        handleWebGuestAuditRequest(request),
    },
  },
});
