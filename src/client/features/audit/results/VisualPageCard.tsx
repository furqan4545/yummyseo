import { WarningIcon } from "@phosphor-icons/react";
import { CopyButton } from "@/client/components/optic";
import type { AuditAiReport } from "@/shared/audit-ai-report";
import type { MarkedText, PageMarks } from "@/shared/audit-page-marks";

type AiPage = AuditAiReport["pages"][number];

/** How long Google shows a title or description, as the audit's rules say. */
const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;

/**
 * How serious a problem or page is, not by colour alone: a warning sign for
 * serious, a dot for to improve, and the word for screen readers.
 */
export function ToneMark({ tone }: { tone: string | undefined }) {
  const serious = tone === "red";
  return (
    <>
      {serious ? (
        <WarningIcon weight="fill" className="o-vr-sign" aria-hidden />
      ) : (
        <i className="o-vr-dot" aria-hidden />
      )}
      <span className="o-sr">{serious ? "Serious: " : "To improve: "}</span>
    </>
  );
}

/** One page as Google shows it, its problems marked, and the AI's fixes. */
export function PageCard({
  url,
  path,
  host,
  marks,
  ai,
  onShowPage,
}: {
  url: string;
  path: string;
  host: string;
  marks: PageMarks;
  ai: AiPage | undefined;
  onShowPage: (url: string) => void;
}) {
  const crumbs = path === "/" ? [] : path.split("/").filter(Boolean);
  const lines = [
    ...marks.title.notes.map((note) => ({
      key: `t:${note}`,
      tone: marks.title.tone ?? "yellow",
      label: "Title",
      text: note,
    })),
    ...marks.description.notes.map((note) => ({
      key: `d:${note}`,
      tone: marks.description.tone ?? "yellow",
      label: "Description",
      text: note,
    })),
    ...marks.rows.map((row) => ({
      key: `r:${row.issueType}`,
      tone: row.tone,
      label: row.count > 1 ? `${row.label} ×${row.count}` : row.label,
      text: row.details.join(" · "),
    })),
  ];

  return (
    <li className="o-vr-page" data-tone={marks.tone}>
      <header className="o-vr-page-head">
        <ToneMark tone={marks.tone} />
        <button
          type="button"
          className="o-vr-path"
          onClick={() => onShowPage(url)}
        >
          {path}
        </button>
        <span className="o-vr-n">
          {lines.length} {lines.length === 1 ? "problem" : "problems"}
        </span>
      </header>

      <figure className="o-vr-serp" aria-label="How Google shows this page">
        <p className="o-vr-serp-url">
          {host}
          {crumbs.map((crumb, index) => (
            <span key={`${index}:${crumb}`}> › {crumb}</span>
          ))}
        </p>
        <Marked
          mark={marks.title}
          className="o-vr-serp-title"
          empty="No title"
        />
        <Marked
          mark={marks.description}
          className="o-vr-serp-desc"
          empty="No description"
        />
      </figure>

      <ul className="o-vr-problems">
        {lines.map((line) => (
          <li key={line.key} data-tone={line.tone}>
            <ToneMark tone={line.tone} />
            <span>
              <b>{line.label}</b>
              {line.text ? ` · ${line.text}` : null}
            </span>
          </li>
        ))}
      </ul>

      {ai ? (
        <div className="o-vr-fix">
          <b>Fix</b>
          {ai.fixes.length > 0 ? (
            <ul className="o-vr-list">
              {ai.fixes.map((fix, index) => (
                <li key={`${index}:${fix}`}>
                  <i className="o-vr-bullet" aria-hidden />
                  <span>{fix}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {ai.newTitle ? (
            <Suggestion label="New title" text={ai.newTitle} max={TITLE_MAX} />
          ) : null}
          {ai.newDescription ? (
            <Suggestion
              label="New description"
              text={ai.newDescription}
              max={DESCRIPTION_MAX}
            />
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/**
 * A title or description as Google shows it: the cut-off part, a text
 * that is wrong as a whole, or a missing one, marked in its tone.
 */
function Marked({
  mark,
  className,
  empty,
}: {
  mark: MarkedText;
  className: string;
  empty: string;
}) {
  if (mark.missing || !mark.text) {
    return (
      <p className={className}>
        <span className="o-vr-missing" data-tone={mark.tone ?? "red"}>
          {empty}
        </span>
      </p>
    );
  }
  if (mark.cutAt !== null && mark.tone) {
    return (
      <p className={className}>
        {mark.text.slice(0, mark.cutAt)}
        <mark className="o-vr-cut" data-tone={mark.tone}>
          {mark.text.slice(mark.cutAt)}
        </mark>
      </p>
    );
  }
  if (mark.whole && mark.tone) {
    return (
      <p className={className}>
        <mark className="o-vr-whole" data-tone={mark.tone}>
          {mark.text}
        </mark>
      </p>
    );
  }
  return <p className={className}>{mark.text}</p>;
}

/** A rewrite the AI suggests, with its length against Google's limit. */
export function Suggestion({
  label,
  text,
  max,
}: {
  label: string;
  text: string;
  max: number;
}) {
  const fits = text.length <= max;
  return (
    <div className="o-vr-suggest">
      <span className="o-vr-suggest-k">{label}</span>
      <span className="o-vr-suggest-v">{text}</span>
      <span className="o-vr-suggest-n" data-fits={fits}>
        {text.length}/{max}
      </span>
      <CopyButton
        value={text}
        iconOnly
        variant="quiet"
        ariaLabel={`Copy the ${label.toLowerCase()}`}
        successMessage={`${label} copied`}
      />
    </div>
  );
}
