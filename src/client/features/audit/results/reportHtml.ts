/**
 * The AI report as one HTML file that looks the way it does on screen: its
 * own markup with only the styles it uses, its buttons taken out, and the
 * whole report as a prompt for an AI agent at the end. A person opens it in
 * a browser or prints it; an AI it is uploaded to reads it like any document.
 */

/** Pseudo-elements, which querySelector can't match: dropped for the test. */
const PSEUDO_ELEMENT =
  /::?(before|after|marker|placeholder|selection|backdrop|file-selector-button|-webkit-[\w-]+|-moz-[\w-]+)/g;

/** Selectors that style the page itself rather than the report. */
const PAGE_SELECTOR = /(^|[\s,>+~(])(:root|html|body|\*)/;

/** Keeps a rule only when something in the report uses it. */
function usedCss(rules: CSSRuleList, doc: Document, base: string): string[] {
  return Array.from(rules).flatMap((rule) => {
    if (rule instanceof CSSStyleRule) {
      if (PAGE_SELECTOR.test(rule.selectorText)) return [rule.cssText];
      try {
        const selector = rule.selectorText.replace(PSEUDO_ELEMENT, "");
        return doc.querySelector(selector) ? [rule.cssText] : [];
      } catch {
        return [rule.cssText];
      }
    }
    if (rule instanceof CSSFontFaceRule) {
      return [absoluteUrls(rule.cssText, base)];
    }
    if (rule instanceof CSSKeyframesRule || rule instanceof CSSImportRule) {
      return [];
    }
    // @media, @supports, @layer and @container blocks: their used rules,
    // under the same condition.
    if ("cssRules" in rule && rule.cssRules instanceof CSSRuleList) {
      const inner = usedCss(rule.cssRules, doc, base);
      if (inner.length === 0) return [];
      const prelude = rule.cssText.slice(0, rule.cssText.indexOf("{"));
      return [`${prelude}{${inner.join("\n")}}`];
    }
    // @layer statements and @property: small, and the order needs them.
    return [rule.cssText];
  });
}

/** Font files load from the app, so the file keeps its type when online. */
function absoluteUrls(css: string, base: string) {
  return css.replace(/url\("?([^")]+)"?\)/g, (match, url: string) => {
    if (/^(data:|https?:)/.test(url)) return match;
    try {
      return `url("${new URL(url, base).href}")`;
    } catch {
      return match;
    }
  });
}

const DEV_SOURCE = "data-tsd-source";

/**
 * Each icon drawn once and used where it shows: the report repeats a few
 * icons on every line, and the file is read by AIs that pay for every byte.
 */
function shareIcons(report: HTMLElement, doc: Document) {
  const sprite = doc.createElementNS(SVG_NS, "svg");
  sprite.setAttribute("style", "display: none");
  const ids = new Map<string, string>();
  report.querySelectorAll("svg").forEach((svg) => {
    const viewBox = svg.getAttribute("viewBox") ?? "";
    const key = `${viewBox}|${svg.innerHTML}`;
    let id = ids.get(key);
    if (!id) {
      id = `rx-icon-${ids.size}`;
      ids.set(key, id);
      const symbol = doc.createElementNS(SVG_NS, "symbol");
      symbol.setAttribute("id", id);
      if (viewBox) symbol.setAttribute("viewBox", viewBox);
      symbol.innerHTML = svg.innerHTML;
      sprite.appendChild(symbol);
    }
    const use = doc.createElementNS(SVG_NS, "use");
    use.setAttribute("href", `#${id}`);
    svg.replaceChildren(use);
  });
  return sprite;
}

const SVG_NS = "http://www.w3.org/2000/svg";

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char] ?? char,
  );

export function reportHtml(
  root: HTMLElement,
  { title, prompt }: { title: string; prompt: string },
) {
  const doc = document.implementation.createHTMLDocument(title);
  for (const attr of Array.from(document.documentElement.attributes)) {
    doc.documentElement.setAttribute(attr.name, attr.value);
  }
  doc.body.className = document.body.className;

  const report = root.cloneNode(true);
  if (!(report instanceof HTMLElement)) throw new Error("Not an element");
  // Actions do nothing in a file: copy, download, regenerate, see more.
  report
    .querySelectorAll(".o-btn, .o-vr-more button")
    .forEach((element) => element.remove());
  // Page links stay as their text.
  report.querySelectorAll("button").forEach((button) => {
    const span = doc.createElement("span");
    span.className = button.className;
    span.innerHTML = button.innerHTML;
    button.replaceWith(span);
  });
  // The dev build marks every element with its source line.
  report.removeAttribute(DEV_SOURCE);
  report
    .querySelectorAll(`[${DEV_SOURCE}]`)
    .forEach((element) => element.removeAttribute(DEV_SOURCE));
  const icons = shareIcons(report, doc);

  // The report's styles hang off the screens around it
  // (`.o-area-audit .o-vr-sec`): the same classes, without their layout.
  let wrapped: HTMLElement = report;
  for (
    let parent = root.parentElement;
    parent && parent !== document.body;
    parent = parent.parentElement
  ) {
    const wrap = doc.createElement("div");
    wrap.className = `${parent.className} rx-wrap`;
    for (const attr of Array.from(parent.attributes)) {
      if (attr.name.startsWith("data-") && attr.name !== DEV_SOURCE) {
        wrap.setAttribute(attr.name, attr.value);
      }
    }
    wrap.appendChild(wrapped);
    wrapped = wrap;
  }

  const header = doc.createElement("header");
  header.className = "rx-head";
  header.innerHTML = `<h1>${escapeHtml(title)}</h1><p>To fix these problems, upload this file to your AI (Claude, ChatGPT) or give it to your coding agent, and ask it to fix the problems in the report. The same report as plain text is at the end.</p>`;

  const text = doc.createElement("details");
  text.className = "rx-text";
  text.innerHTML = `<summary>The report as text, for an AI agent</summary><pre>${escapeHtml(prompt)}</pre>`;

  doc.body.appendChild(icons);
  doc.body.appendChild(header);
  doc.body.appendChild(wrapped);
  doc.body.appendChild(text);

  const css = Array.from(document.styleSheets).flatMap((sheet) => {
    try {
      return usedCss(sheet.cssRules, doc, sheet.href ?? location.href);
    } catch {
      // A stylesheet from another origin can't be read.
      return [];
    }
  });
  const style = doc.createElement("style");
  style.textContent = [
    ...css,
    `.rx-wrap { display: block !important; position: static !important; inset: auto !important; width: auto !important; height: auto !important; min-height: 0 !important; max-height: none !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; border: 0 !important; transform: none !important; }`,
    // The app locks the page (`html, body { height: 100%; overflow: hidden }`)
    // and scrolls inside its panes; the file has no panes, so the page
    // itself scrolls.
    `html, body { height: auto !important; overflow: visible !important; touch-action: auto !important; }`,
    `body { max-width: 1100px; margin: 0 auto !important; padding: 40px 32px 64px !important; }`,
    `.rx-head { margin-bottom: 28px; }`,
    `.rx-head h1 { margin: 0 0 6px; font-size: 22px; line-height: 1.25; }`,
    `.rx-head p { margin: 0; max-width: 68ch; color: var(--o-ink-3); }`,
    `.rx-text { margin-top: 40px; }`,
    `.rx-text summary { cursor: pointer; color: var(--o-ink-3); }`,
    `.rx-text pre { white-space: pre-wrap; font-size: 12px; line-height: 1.5; }`,
    `@media print { .rx-text { display: none; } }`,
  ].join("\n");
  doc.head.appendChild(style);

  return `<!doctype html>\n${doc.documentElement.outerHTML}`;
}
