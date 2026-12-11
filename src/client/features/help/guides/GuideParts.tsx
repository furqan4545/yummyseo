import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { CheckCircleIcon } from "@phosphor-icons/react";
import { CopyButton } from "@/client/components/optic";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { Section } from "@/client/features/settings/optic/layout";
import type { GuideShot } from "@/client/features/help/guides/shots";
import { getLastProjectId } from "@/client/lib/active-project";
import type { SetupGuideStatus } from "@/serverFunctions/setupGuides";

/** What every guide's content gets: what is already set up. */
export type GuideProps = { status: SetupGuideStatus };

/** Whether a guide's connection is ready, in words beside the dot. */
export function GuideStatus({ done }: { done: boolean | null }) {
  if (done === null) return null;
  return (
    <span className="o-ws-status" data-tone={done ? "ok" : undefined}>
      {done ? "Ready" : "Not set up"}
    </span>
  );
}

/**
 * A screenshot of a step, with the thing to click ringed in the image. It
 * opens full size in a new tab, for the small print.
 */
export function Shot({ shot }: { shot: GuideShot }) {
  return (
    <figure className="o-guide-shot">
      <a
        href={shot.src}
        target="_blank"
        rel="noreferrer"
        aria-label={`Open the screenshot full size: ${shot.alt}`}
      >
        <img
          src={shot.src}
          width={shot.width}
          height={shot.height}
          alt={shot.alt}
          loading="lazy"
          decoding="async"
        />
      </a>
    </figure>
  );
}

/** A value to paste somewhere else: its name, the value, a copy button. */
export function CopyValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="o-guide-copy">
      <span className="o-guide-copy-label">{label}</span>
      <div className="o-ws-cmd">
        <pre>
          <code>{value}</code>
        </pre>
        <CopyButton
          value={value}
          successMessage={`${label} copied`}
          label={`Copy ${label}`}
          variant="quiet"
          iconOnly
        />
      </div>
    </div>
  );
}

/** A link out to the page a step happens on. */
export function StepLink({ url, label }: { url: string; label: string }) {
  return (
    <p>
      <SafeExternalLink url={url} label={label} className="o-ws-link" />
    </p>
  );
}

/**
 * A link to a page of the project the reader last opened. With none yet,
 * it opens Projects to pick one.
 */
export function ProjectPageLink({
  page,
  label,
}: {
  page:
    | "/p/$projectId/settings/integrations"
    | "/p/$projectId/settings"
    | "/p/$projectId/local-seo"
    | "/p/$projectId/sam"
    | "/p/$projectId/audit";
  label: string;
}) {
  const projectId = getLastProjectId();
  return (
    <p>
      {projectId ? (
        <Link className="o-ws-link" to={page} params={{ projectId }}>
          {label}
        </Link>
      ) : (
        <Link className="o-ws-link" to="/projects">
          Open a project first
        </Link>
      )}
    </p>
  );
}

/** One numbered step: what to do, then the values and the screenshot. */
export function GuideStep({
  title,
  shot,
  children,
}: {
  title: string;
  shot?: GuideShot;
  children?: ReactNode;
}) {
  return (
    <li>
      <div className="o-ws-step o-guide-step">
        <span className="o-ws-step-title">{title}</span>
        {children}
        {shot ? <Shot shot={shot} /> : null}
      </div>
    </li>
  );
}

/**
 * A part of a guide, such as "Create the key" or "Connect your account".
 * When `done`, the steps fold under a line saying so: someone already did
 * this part, so nobody repeats it by accident, but they stay one click away.
 */
export function GuidePart({
  title,
  description,
  done,
  doneLabel,
  children,
}: {
  title: string;
  description?: ReactNode;
  done?: boolean;
  /** What is already true, for example "This deployment has a Google client." */
  doneLabel?: string;
  /** The part's `GuideStep`s. */
  children: ReactNode;
}) {
  const steps = (
    <ol className="o-ws-steps o-ws-help-steps o-guide-steps">{children}</ol>
  );
  return (
    <Section title={title} description={description}>
      {done ? (
        <>
          <div className="o-ws-note o-ws-note-ok o-guide-done">
            <CheckCircleIcon aria-hidden weight="fill" />
            <div className="o-ws-note-text">
              <p>{doneLabel ?? "Already done."}</p>
            </div>
          </div>
          <details className="o-guide-again">
            <summary>Show the steps anyway</summary>
            {steps}
          </details>
        </>
      ) : (
        steps
      )}
    </Section>
  );
}

/**
 * Where a deployment keeps its secrets, for steps that add one. The lines
 * to paste come first, then each way of running YummySEO.
 */
export function SecretPlaces({
  names,
  docker,
  auditWorker = false,
  restartNote,
  children,
}: {
  /** The variables to set, in order. */
  names: string[];
  /** Replaces the Docker line, for a secret Docker makes by itself. */
  docker?: ReactNode;
  /** The site-audit Worker reads these too, so wrangler installs set it twice. */
  auditWorker?: boolean;
  restartNote?: ReactNode;
  /** Anything else to set first, before the restart. */
  children?: ReactNode;
}) {
  const lines = names.map((name) => `${name}=`).join("\n");
  return (
    <>
      <p>Add these lines, each with its value after the equals sign:</p>
      <CopyValue
        label={names.length > 1 ? "Variable names" : "Variable name"}
        value={lines}
      />
      <ul>
        <li>
          Running it on your computer (<code>pnpm dev</code>): the{" "}
          <code>.env.local</code> file in the YummySEO folder.
        </li>
        <li>
          Docker:{" "}
          {docker ?? (
            <>
              <code>deploy/standalone/.env</code>, then run{" "}
              <code>
                docker compose up -d --force-recreate init web crawl-gateway
              </code>
              .
            </>
          )}
        </li>
        <li>
          Cloudflare: <code>.env.selfhost</code> in the YummySEO folder, then
          run <code>pnpm deploy:selfhost --yes</code>. Not in the Cloudflare
          dashboard: each deploy replaces what's set there. Set up before{" "}
          <code>deploy:selfhost</code> existed, with wrangler? Run{" "}
          <code>npx wrangler secret put {names[0]}</code> for each one
          {auditWorker ? (
            <>
              , then again with <code>--name open-seo-audit</code> for the
              site-audit Worker
            </>
          ) : null}
          .
        </li>
      </ul>
      {children}
      <p>
        {restartNote ??
          "Then restart YummySEO so it reads them. On your computer: stop pnpm dev with Control-C and start it again."}
      </p>
    </>
  );
}

/** What to do when a step fails: the message or symptom, then the fix. */
export function GuideTroubles({
  items,
}: {
  items: { problem: string; fix: ReactNode }[];
}) {
  return (
    <Section title="If something goes wrong">
      <dl className="o-guide-faq">
        {items.map((item) => (
          <div key={item.problem}>
            <dt>{item.problem}</dt>
            <dd>{item.fix}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
