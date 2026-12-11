import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { z } from "zod";
import { useAppForm } from "@/client/components/form/useAppForm";
import { BookOpenTextIcon, PuzzlePieceIcon } from "@phosphor-icons/react";
import { Btn, btnClass } from "@/client/components/optic";
import {
  AuthPageCard,
  AuthPageShell,
  TermsAgreementNotice,
} from "@/client/features/auth/AuthPage";
import { rememberFreeAuditUrl } from "@/client/features/auth/freeAuditSite";
import {
  GuestGoogleButton,
  useGuestGoogleSignIn,
} from "@/client/features/auth/GuestSignIn";
import {
  TURNSTILE_SITE_KEY,
  TurnstileWidget,
  useTurnstileCaptcha,
} from "@/client/features/auth/TurnstileWidget";
import { getLastProjectId } from "@/client/lib/active-project";
import { useRedirectPending } from "@/client/lib/useRedirectPending";
import { getFormError } from "@/client/lib/forms";
import { normalizeAuthRedirect } from "@/lib/auth-redirect";
import { GUEST_MAX_AUDIT_PAGES } from "@/shared/audit-limits";

const URL_HINT = "Enter your site’s address, like example.com.";

const freeAuditSchema = z.object({
  url: z.string().trim().min(1, URL_HINT),
});

const NEW_VISITOR_TITLE = "Audit your site free";
// "account needed." stays on one line, so the helper never ends on one word.
const NEW_VISITOR_HELPER = `Find broken pages, weak titles and pages search engines can’t index, on up to ${GUEST_MAX_AUDIT_PAGES} pages. No account\u00a0needed.`;

/** The home page's title and description, for its <head> too. */
export const FREE_AUDIT_HEAD = {
  title: NEW_VISITOR_TITLE,
  description: NEW_VISITOR_HELPER.replace("\u00a0", " "),
};

const responseSchema = z.union([
  z.object({ redirectTo: z.string() }),
  z.object({ error: z.string() }),
]);

/** What's wrong with the address the server refused, or null. */
function urlProblem(code: string | null) {
  if (code === "VALIDATION_ERROR") return URL_HINT;
  if (code === "CRAWL_TARGET_BLOCKED") {
    return "That address can’t be audited. Enter a public website, like example.com.";
  }
  return null;
}

/** The pages the guest rules send a refused visitor to (web-guest.ts). */
function isAccountPage(redirectTo: string) {
  const path = redirectTo.split("?")[0];
  return path === "/sign-up" || path === "/sign-in";
}

/**
 * The hosted home page for a visitor who isn't signed in: a free site audit
 * with no account (src/server/auth/web-guest.ts). The server signs the browser
 * in as a guest and answers with the audit's page, opened with a full load so
 * the app starts with the new session. Signing in comes later, for the AI
 * report, and the audit comes along.
 */
export function FreeAuditPage({ guest = false }: { guest?: boolean }) {
  if (guest) return <ReturningGuestPage />;
  return <NewVisitorPage />;
}

/**
 * The home page before the app knows who is visiting: the server sends it, so
 * search engines and link previews read a title and a description, and it
 * stays up while the session loads. No field or button, because a signed-in
 * visitor moves on to their projects.
 */
export function FreeAuditHomeShell() {
  return (
    <AuthPageShell>
      <AuthPageCard title={NEW_VISITOR_TITLE} helperText={NEW_VISITOR_HELPER} />
    </AuthPageShell>
  );
}

/**
 * The free Claude plugin and the blog were yummyseo.com before the app took
 * its home page; visitors who came for them go straight there. Static pages,
 * so plain links.
 */
function ExploreLinks({ google }: { google?: ReactNode }) {
  return (
    <>
      <div aria-hidden="true" className="o-auth-or">
        or
      </div>
      {google}
      <nav aria-label="More from YummySEO" className="o-explore-links">
        <a href="/plugin" className={btnClass("secondary", "lg")}>
          <PuzzlePieceIcon aria-hidden />
          Claude plugin
        </a>
        <a href="/blog" className={btnClass("secondary", "lg")}>
          <BookOpenTextIcon aria-hidden />
          Blog
        </a>
      </nav>
    </>
  );
}

/**
 * A visitor who already ran a free audit as a guest: back to their audits,
 * Google sign-in to keep them in an account (it claims the guest's workspace),
 * or out to the plugin and the blog. Another audit starts from Site Audit.
 */
function ReturningGuestPage() {
  const lastProjectId = getLastProjectId();
  const google = useGuestGoogleSignIn();
  return (
    <AuthPageShell>
      <AuthPageCard
        title="Welcome back"
        helperText="Your free audit is saved in this browser. Sign in with Google to keep it in an account."
      >
        {lastProjectId ? (
          <Link
            to="/p/$projectId/audit"
            params={{ projectId: lastProjectId }}
            className={`${btnClass("primary", "lg")} w-full`}
          >
            Continue to your audits
          </Link>
        ) : (
          <Link
            to="/projects"
            className={`${btnClass("primary", "lg")} w-full`}
          >
            Continue to your audits
          </Link>
        )}
        <GuestGoogleButton google={google} wide>
          Continue with Google
        </GuestGoogleButton>
        {google.error ? (
          <p className="o-auth-error" role="alert">
            {google.error}
          </p>
        ) : null}
        <TermsAgreementNotice action="By continuing with Google" />
        <ExploreLinks />
      </AuthPageCard>
    </AuthPageShell>
  );
}

function NewVisitorPage() {
  // Google signs a returning visitor in to their audits, or makes a new
  // account; there is no separate sign-in link.
  const google = useGuestGoogleSignIn();
  const captcha = useTurnstileCaptcha();
  // Back from the audit, the button is ready again.
  const [leaving, setLeaving] = useRedirectPending(false);
  const form = useAppForm({
    defaultValues: { url: "" },
    validators: { onSubmit: freeAuditSchema },
    onSubmit: async ({ formApi, value }) => {
      let code: string | null = null;
      try {
        const response = await fetch("/api/guest-audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: value.url.trim(),
            turnstileToken: captcha.tokenRef.current ?? undefined,
          }),
        });
        const body = responseSchema.safeParse(
          await response.json().catch(() => null),
        );
        if (body.success && "redirectTo" in body.data) {
          const redirectTo = normalizeAuthRedirect(body.data.redirectTo);
          // Refused a guest audit: the account page names the site it's for.
          if (isAccountPage(redirectTo)) rememberFreeAuditUrl(value.url.trim());
          setLeaving(true);
          window.location.assign(redirectTo);
          return;
        }
        code = body.success && "error" in body.data ? body.data.error : null;
      } catch {
        // A network failure reads as the generic message below.
      }
      // Turnstile tokens are single-use: a retry needs a new one.
      if (TURNSTILE_SITE_KEY) captcha.reset();
      // A bad address shows under the field; anything else under the form.
      const problem = urlProblem(code);
      formApi.setErrorMap({
        onSubmit: problem
          ? { fields: { url: problem } }
          : {
              form: "The audit couldn’t start. Try again in a moment.",
              fields: {},
            },
      });
    },
  });

  return (
    <AuthPageShell>
      <AuthPageCard
        title={NEW_VISITOR_TITLE}
        helperText={NEW_VISITOR_HELPER}
        footer={<TermsAgreementNotice action="By continuing" />}
      >
        <form.AppForm>
          <form.Form className="space-y-4">
            <form.AppField name="url">
              {(field) => (
                <field.TextField
                  label="Website"
                  placeholder="example.com"
                  inputMode="url"
                  autoComplete="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                />
              )}
            </form.AppField>
            <TurnstileWidget
              onToken={captcha.onToken}
              resetNonce={captcha.resetNonce}
            />
            <form.Subscribe
              selector={(state) => ({
                submitError: state.errorMap.onSubmit,
                isSubmitting: state.isSubmitting,
              })}
            >
              {({ submitError, isSubmitting }) => {
                const errorMessage = getFormError(submitError);
                const pending = isSubmitting || leaving;
                return (
                  <>
                    {errorMessage ? (
                      <p className="o-auth-error" role="alert">
                        {errorMessage}
                      </p>
                    ) : null}
                    <Btn
                      type="submit"
                      variant="primary"
                      size="lg"
                      className="w-full"
                      pending={pending}
                      disabled={
                        Boolean(TURNSTILE_SITE_KEY) && !captcha.hasToken
                      }
                    >
                      {pending ? "Starting audit…" : "Start free audit"}
                    </Btn>
                    <span className="o-sr" role="status">
                      {pending ? "Starting your audit" : ""}
                    </span>
                  </>
                );
              }}
            </form.Subscribe>
          </form.Form>
        </form.AppForm>
        <ExploreLinks
          google={
            <>
              <GuestGoogleButton google={google} wide>
                Continue with Google
              </GuestGoogleButton>
              {google.error ? (
                <p className="o-auth-error" role="alert">
                  {google.error}
                </p>
              ) : null}
            </>
          }
        />
      </AuthPageCard>
    </AuthPageShell>
  );
}
