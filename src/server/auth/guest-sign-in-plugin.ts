import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";
import { isGuestEmail } from "@/shared/guest-account";

// Signs the browser in as a guest the server has just made for the home
// page's free audit (web-guest.ts), with a real Better Auth session and its
// cookies. The endpoint has no path, so Better Auth's router never serves it:
// only server code reaches it, as auth.api.signInGuest. It refuses anyone who
// isn't a guest, so it can never sign in as a real account. Registered in
// hosted mode only (lib/auth.ts).

export function guestSignInPlugin() {
  return {
    id: "guest-sign-in",
    endpoints: {
      signInGuest: createAuthEndpoint(
        { method: "POST", body: z.object({ userId: z.string().min(1) }) },
        async (ctx) => {
          const { internalAdapter } = ctx.context;
          const user = await internalAdapter.findUserById(ctx.body.userId);
          if (!user || !isGuestEmail(user.email)) {
            throw new APIError("BAD_REQUEST", { message: "Not a guest." });
          }
          const session = await internalAdapter.createSession(user.id);
          await setSessionCookie(ctx, { session, user });
          return ctx.json({ userId: user.id });
        },
      ),
    },
  } satisfies BetterAuthPlugin;
}
