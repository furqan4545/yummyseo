// Guest accounts (src/server/auth/guest-accounts.ts) get a placeholder email
// on a reserved .invalid domain, which no mail server will ever accept. It
// keeps the user table's required, unique email column satisfied and marks
// addresses that must never be emailed.
const GUEST_EMAIL_DOMAIN = "guest.yummyseo.invalid";

export function guestEmail(userId: string) {
  return `${userId}@${GUEST_EMAIL_DOMAIN}`;
}

export function isGuestEmail(email: string | null | undefined) {
  return Boolean(email?.toLowerCase().endsWith(`@${GUEST_EMAIL_DOMAIN}`));
}

// The `agent` recorded for a guest made by the home page's free audit
// (src/server/auth/web-guest.ts) rather than by an AI agent connecting.
export const WEB_GUEST_AGENT = "web";
