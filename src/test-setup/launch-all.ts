import { vi } from "vitest";
import type * as Launch from "@/shared/launch";

// Tests run with every feature launched, so the code of features that aren't
// launched yet stays built and tested (src/shared/launch.ts).
vi.mock("@/shared/launch", async (importOriginal) => {
  const actual = await importOriginal<typeof Launch>();
  return {
    ...actual,
    LAUNCHED: Object.fromEntries(
      Object.keys(actual.LAUNCHED).map((feature) => [feature, true]),
    ),
  };
});
