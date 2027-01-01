import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import {
  createForegroundRefresh,
  MIN_BACKGROUND_MS,
} from "@/lib/query-cache/focus-refresh";

describe("createForegroundRefresh", () => {
  let now = 0;
  let refreshes = 0;
  let onChange: (state: string) => void;
  beforeEach(() => {
    now = 1;
    refreshes = 0;
    onChange = createForegroundRefresh(
      () => refreshes++,
      () => now
    );
  });

  it("refreshes after 10 minutes in the background", () => {
    onChange("inactive");
    onChange("background");
    now += MIN_BACKGROUND_MS;
    onChange("active");
    assert.equal(refreshes, 1);
  });

  it("leaves the screen alone after a short absence", () => {
    onChange("background");
    now += MIN_BACKGROUND_MS - 1;
    onChange("active");
    assert.equal(refreshes, 0);
  });

  it("ignores inactive, and forgets an absence once handled", () => {
    onChange("inactive");
    now += MIN_BACKGROUND_MS;
    onChange("active");
    onChange("background");
    onChange("active");
    now += MIN_BACKGROUND_MS;
    onChange("inactive");
    onChange("active");
    assert.equal(refreshes, 0);
  });
});
