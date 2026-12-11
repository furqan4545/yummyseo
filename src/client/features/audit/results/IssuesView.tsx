import { Fragment, useRef, type KeyboardEvent } from "react";
import { CheckCircleIcon } from "@phosphor-icons/react";
import { fmtInt, SectionMessage } from "@/client/components/optic";
import type { AuditRef } from "@/client/features/audit/results/issueData";
import type { IssueGroup } from "@/shared/audit-issue-details";
import { IssueDetail } from "@/client/features/audit/results/IssueDetail";
import {
  SEVERITIES,
  SEVERITY_META,
  SeverityLabel,
} from "@/client/features/audit/display";

/** A page opened from the report: `page:<url>` in the `issue` search param. */
export const PAGE_PREFIX = "page:";

/**
 * Every problem type, worst first: what one means, how to fix it, and the
 * pages that have it. A page's own problems open from the Pages tab.
 */
export function IssuesView({
  auditRef,
  groups,
  pageCount,
  canonicalHost,
  current,
  onCurrentChange,
  onShowPage,
}: {
  auditRef: AuditRef;
  groups: IssueGroup[];
  pageCount: number;
  canonicalHost: string;
  /** The open issue type. */
  current: string | undefined;
  onCurrentChange: (next: string | undefined) => void;
  onShowPage: (url: string) => void;
}) {
  if (groups.length === 0) {
    return (
      <SectionMessage icon={CheckCircleIcon} title="No issues found" divider />
    );
  }
  const group = groups.find((item) => item.issueType === current) ?? groups[0];

  return (
    <div className="o-split">
      <div className="o-split-list">
        <div className="o-list-head">
          <span className="o-list-count o-tnum">
            {fmtInt(groups.length)}{" "}
            {groups.length === 1 ? "issue type" : "issue types"}
          </span>
        </div>
        <IssueTypeList
          groups={groups}
          currentType={group.issueType}
          pageCount={pageCount}
          onSelect={(issueType) => onCurrentChange(issueType)}
        />
      </div>
      <div className="o-split-detail" id="issue-detail">
        <IssueDetail
          key={group.issueType}
          auditRef={auditRef}
          group={group}
          pageCount={pageCount}
          canonicalHost={canonicalHost}
          onShowPage={onShowPage}
        />
      </div>
    </div>
  );
}

/** Up and down move through a list of row buttons, and open the row. */
function useRowKeys() {
  const ref = useRef<HTMLDivElement>(null);
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1, j: 1, k: -1 }[event.key];
    if (!step || !ref.current) return;
    const rows = [
      ...ref.current.querySelectorAll<HTMLButtonElement>("button.o-irow"),
    ];
    const index = rows.findIndex((row) => row === document.activeElement);
    const next = rows[Math.max(0, Math.min(rows.length - 1, index + step))];
    if (!next) return;
    event.preventDefault();
    next.focus();
    next.click();
  };
  return { ref, onKeyDown };
}

/** On one column, the detail sits under the list: bring it into view. */
function revealDetail() {
  const detail = document.getElementById("issue-detail");
  if (!detail) return;
  if (detail.offsetTop > (detail.parentElement?.offsetTop ?? 0) + 4) {
    detail.scrollIntoView({ block: "start", behavior: "smooth" });
  }
}

function IssueTypeList({
  groups,
  currentType,
  pageCount,
  onSelect,
}: {
  groups: IssueGroup[];
  currentType: string;
  pageCount: number;
  onSelect: (issueType: string) => void;
}) {
  const keys = useRowKeys();
  const sections = SEVERITIES.map((severity) => ({
    severity,
    groups: groups.filter((group) => group.severity === severity),
  })).filter((section) => section.groups.length > 0);

  // One list per severity under its heading; up and down move across them.
  return (
    <div
      ref={keys.ref}
      className="o-ilist"
      role="group"
      aria-labelledby="issue-types-title"
      onKeyDown={keys.onKeyDown}
    >
      <h3 id="issue-types-title" className="o-sr">
        Issue types
      </h3>
      {sections.map((section) => (
        <Fragment key={section.severity}>
          <h4 className="o-isec">
            <SeverityLabel severity={section.severity}>
              {SEVERITY_META[section.severity].plural}
            </SeverityLabel>
            <span className="o-isec-n o-tnum">
              {fmtInt(section.groups.length)}{" "}
              {section.groups.length === 1 ? "type" : "types"}
            </span>
          </h4>
          <ul aria-label={SEVERITY_META[section.severity].plural}>
            {section.groups.map((group) => {
              const on = group.issueType === currentType;
              return (
                <li key={group.issueType}>
                  <button
                    type="button"
                    className="o-irow"
                    aria-current={on ? "true" : undefined}
                    onClick={() => {
                      onSelect(group.issueType);
                      revealDetail();
                    }}
                  >
                    <i className="o-row-lens" aria-hidden />
                    <span className="o-irow-t">{group.title}</span>
                    <span
                      className="o-irow-n o-tnum"
                      title={`${fmtInt(group.count)} of ${fmtInt(pageCount)} pages`}
                    >
                      {fmtInt(group.count)}
                      <span className="o-sr"> pages</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Fragment>
      ))}
    </div>
  );
}
