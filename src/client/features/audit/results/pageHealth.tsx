import {
  CheckCircleIcon,
  CircleDashedIcon,
  InfoIcon,
  LinkBreakIcon,
  WarningIcon,
  XCircleIcon,
  type Icon,
} from "@phosphor-icons/react";
import { cssVars } from "@/client/components/optic";

/**
 * A page's state in the report: its worst issue, didn't load, no issues, or
 * not crawled. Each state has its own icon shape and its own name, so the
 * report never relies on colour alone.
 */
export type PageHealth = "critical" | "failed" | "warning" | "notice" | "good";
export type PageState = PageHealth | "unchecked";

export const PAGE_STATES: PageState[] = [
  "critical",
  "failed",
  "warning",
  "notice",
  "good",
  "unchecked",
];

export const PAGE_STATE_META: Record<
  PageState,
  { one: string; many: string; color: string; icon: Icon }
> = {
  critical: {
    one: "page with a critical issue",
    many: "pages with critical issues",
    color: "var(--o-bad)",
    icon: XCircleIcon,
  },
  failed: {
    one: "page that didn't load",
    many: "pages that didn't load",
    color: "var(--o-bad)",
    icon: LinkBreakIcon,
  },
  warning: {
    one: "page with a warning",
    many: "pages with warnings",
    color: "var(--o-warn)",
    icon: WarningIcon,
  },
  notice: {
    one: "page with notices",
    many: "pages with notices",
    color: "var(--o-info)",
    icon: InfoIcon,
  },
  good: {
    one: "page with no issues",
    many: "pages with no issues",
    color: "var(--o-good)",
    icon: CheckCircleIcon,
  },
  unchecked: {
    one: "page not checked yet",
    many: "pages not checked yet",
    color: "var(--o-ink-3)",
    icon: CircleDashedIcon,
  },
};

/** The state's icon in its colour. Decorative: the text beside it names it. */
export function PageStateIcon({ state }: { state: PageState }) {
  const { icon: StateIcon, color } = PAGE_STATE_META[state];
  return (
    <StateIcon
      className="o-pstate"
      weight={state === "unchecked" || state === "failed" ? "bold" : "fill"}
      style={cssVars({ "--c": color })}
      aria-hidden
    />
  );
}
