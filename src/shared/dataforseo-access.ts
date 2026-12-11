/** Where a workspace adds its own DataForSEO key. */
export const SEO_DATA_SETTINGS_ROUTE = "/settings/data";

export const DATAFORSEO_NOT_CONFIGURED_MESSAGE =
  "SEO data isn't set up for this workspace. The workspace owner can add a DataForSEO API login in YummySEO under Settings, SEO data.";

/**
 * Whose DataForSEO account a workspace's SEO data comes from:
 *  - workspace: its own key; YummySEO charges nothing for it
 *  - platform: the deployment's key, on plan credits when `metered`
 *  - none: no key anywhere, so SEO data features are locked
 */
export type DataforseoAccessSource = "workspace" | "platform" | "none";

/**
 * Errors about the workspace's DataForSEO account as a whole: every call
 * would fail the same way, and the workspace owner fixes them in Settings.
 */
const ACCOUNT_ERROR_CODES = [
  "DATAFORSEO_NOT_CONFIGURED",
  "DATAFORSEO_KEY_INVALID",
  "DATAFORSEO_BALANCE_EMPTY",
] as const;

type DataforseoAccountErrorCode = (typeof ACCOUNT_ERROR_CODES)[number];

export function isDataforseoAccountErrorCode(
  code: string | null | undefined,
): code is DataforseoAccountErrorCode {
  return ACCOUNT_ERROR_CODES.some((accountCode) => accountCode === code);
}
