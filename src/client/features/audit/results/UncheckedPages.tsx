import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { fmtInt } from "@/client/components/optic";
import { displayPath } from "@/shared/audit-issue-details";
import { PageStateIcon } from "@/client/features/audit/results/pageHealth";
import { safeHttpUrl } from "@/shared/safe-url";

/**
 * The pages a crawl found but didn't check, each opening the live page. The
 * server sends the first ones only; the rest are counted.
 */
export function UncheckedPages({
  id,
  urls,
  total,
  canonicalHost,
}: {
  id: string;
  urls: string[];
  total: number;
  canonicalHost: string;
}) {
  return (
    <div id={id} className="o-punchecked">
      <ul className="o-plist" aria-label="Pages not checked">
        {urls.map((url) => {
          const href = safeHttpUrl(url);
          const row = (
            <>
              <PageStateIcon state="unchecked" />
              <span className="o-prow-path">
                {displayPath(url, canonicalHost)}
              </span>
              {href ? (
                <ArrowSquareOutIcon className="o-prow-go" aria-hidden />
              ) : null}
            </>
          );
          return (
            <li key={url}>
              {href ? (
                <a
                  className="o-prow o-prow-unchecked"
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                >
                  {row}
                </a>
              ) : (
                <div className="o-prow o-prow-unchecked">{row}</div>
              )}
            </li>
          );
        })}
      </ul>
      {total > urls.length ? (
        <p className="o-preport-empty">
          And {fmtInt(total - urls.length)} more.
        </p>
      ) : null}
    </div>
  );
}
