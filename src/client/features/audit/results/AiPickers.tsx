import { useId } from "react";
import {
  AI_REPORT_MODEL_IDS,
  AI_REPORT_MODELS,
  aiReportCostText,
  type AiReportModelId,
} from "@/shared/audit-ai-report";

/**
 * The models to write the summary with, cheapest first, each with its cost:
 * AI pages on hosted, else the most it can cost on the person's own
 * OpenRouter key. Native radios, so the arrow keys move the choice; picking
 * runs nothing.
 */
export function AiModelPicker({
  value,
  onChange,
  hosted,
  disabled = false,
}: {
  value: AiReportModelId;
  onChange: (model: AiReportModelId) => void;
  hosted: boolean;
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <div className="o-aimodels">
      <fieldset disabled={disabled}>
        <legend>Pick a summary</legend>
        <div className="o-aimodels-grid" data-cols="2">
          {AI_REPORT_MODEL_IDS.map((id) => {
            const model = AI_REPORT_MODELS[id];
            return (
              <label key={id} className="o-aimodel">
                <input
                  type="radio"
                  name={name}
                  value={id}
                  checked={value === id}
                  onChange={() => onChange(id)}
                />
                <span className="o-aimodel-mark" aria-hidden />
                <span className="o-aimodel-text">
                  <span className="o-aimodel-top">
                    <b>{model.label}</b>
                    <span className="o-aimodel-cost">
                      {aiReportCostText(id, hosted)}
                    </span>
                  </span>
                  <small>{model.name}</small>
                  <small>{model.note}</small>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

/** What to analyse: a summary of the worst pages, or every page's text. */
export type AiScope = "summary" | "site";

export function AiScopePicker({
  value,
  onChange,
  summaryCost,
  siteCost,
  sitePages,
  siteTotal,
  disabled,
}: {
  value: AiScope;
  onChange: (scope: AiScope) => void;
  summaryCost: string;
  siteCost: string;
  sitePages: number | null;
  siteTotal: number | null;
  disabled: boolean;
}) {
  const name = useId();
  const siteOff = sitePages === null || sitePages === 0;
  const tiles = [
    {
      id: "summary" as const,
      label: "Summary",
      cost: summaryCost,
      lines: ["The worst pages, a verdict and the first fixes."],
      off: false,
    },
    {
      id: "site" as const,
      label: siteTotal ? `Every page (${siteTotal})` : "Every page",
      cost: siteOff ? "" : siteCost,
      lines: [
        sitePages === 0
          ? "Every page is checked."
          : siteTotal !== null && sitePages !== null && sitePages < siteTotal
            ? `${sitePages} pages not checked yet.`
            : "Reads each page's text.",
        "Marks weak wording, missing pieces and problems.",
      ],
      off: siteOff,
    },
  ];
  return (
    <div className="o-aimodels">
      <fieldset disabled={disabled}>
        <legend>What to analyse</legend>
        <div className="o-aimodels-grid" data-cols="2">
          {tiles.map((tile) => (
            <label key={tile.id} className="o-aimodel">
              <input
                type="radio"
                name={name}
                value={tile.id}
                checked={value === tile.id}
                disabled={tile.off}
                onChange={() => onChange(tile.id)}
              />
              <span className="o-aimodel-mark" aria-hidden />
              <span className="o-aimodel-text">
                <span className="o-aimodel-top">
                  <b>{tile.label}</b>
                  <span className="o-aimodel-cost">{tile.cost}</span>
                </span>
                {tile.lines.map((line) => (
                  <small key={line}>{line}</small>
                ))}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
