/**
 * The site a visitor typed into the free audit when the guest rules sent them
 * to sign up or sign in instead (src/server/auth/web-guest.ts). Kept for this
 * tab only, so the account page can say what the account is for.
 */
const FREE_AUDIT_URL_KEY = "freeAuditUrl";

export function rememberFreeAuditUrl(url: string) {
  try {
    window.sessionStorage.setItem(FREE_AUDIT_URL_KEY, url);
  } catch {
    // Storage can be off (private browsing, strict modes): the page then
    // shows its usual text.
  }
}

/** The host the visitor typed, like example.com, or null. */
export function readFreeAuditSite(): string | null {
  if (typeof window === "undefined") return null;
  let url: string | null = null;
  try {
    url = window.sessionStorage.getItem(FREE_AUDIT_URL_KEY);
  } catch {
    return null;
  }
  if (!url) return null;
  try {
    const host = new URL(url.includes("://") ? url : `https://${url}`).hostname;
    return host.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}
