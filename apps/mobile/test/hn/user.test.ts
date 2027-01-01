import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { QueryClient } from "@tanstack/react-query";

import { profileStatus } from "@/hooks/use-user";
import { userSubmissionsOptions } from "@/hooks/use-user-submissions";
import type { HNUser } from "@/lib/hn/types";

const user: HNUser = { id: "pg", karma: 1, created: 1 };

describe("profileStatus", () => {
  it("says missing only for a successful null", () => {
    assert.equal(
      profileStatus({ data: null, isError: false, fetchStatus: "idle" }),
      "missing"
    );
    assert.equal(
      profileStatus({ data: undefined, isError: true, fetchStatus: "idle" }),
      "error"
    );
    assert.equal(
      profileStatus({ data: undefined, isError: false, fetchStatus: "paused" }),
      "offline"
    );
  });

  it("is loading while fetching and while the saved cache is restored", () => {
    for (const fetchStatus of ["fetching", "idle"] as const) {
      assert.equal(
        profileStatus({ data: undefined, isError: false, fetchStatus }),
        "loading"
      );
    }
  });

  it("keeps a loaded profile when a refetch fails or is paused", () => {
    assert.equal(
      profileStatus({ data: user, isError: true, fetchStatus: "paused" }),
      "ready"
    );
  });
});

describe("userSubmissionsOptions", () => {
  const originalFetch = globalThis.fetch;
  let queryClient = new QueryClient();
  afterEach(() => {
    globalThis.fetch = originalFetch;
    // Drops the gcTime timers, which would keep the test process alive.
    queryClient.clear();
    queryClient = new QueryClient();
  });

  /** Every item is a comment except `storyId`. */
  function serve(storyId: number) {
    globalThis.fetch = async (input: string | URL | Request) => {
      const id = Number(/item\/(\d+)\.json/.exec(String(input))?.[1]);
      const type = id === storyId ? "story" : "comment";
      return Response.json({ id, type, time: 1 });
    };
  }

  const ids = Array.from({ length: 120 }, (_, index) => index + 1);

  it("reaches a story past the latest 50 items, and ends after the last page", async () => {
    serve(70);
    const pages = await queryClient.fetchInfiniteQuery({
      ...userSubmissionsOptions(ids),
      pages: 10,
    });
    assert.deepEqual(
      pages.pages.map((page) => page.length),
      [50, 50, 20]
    );
    assert.equal(
      pages.pages[0]?.some((item) => item.type === "story"),
      false
    );
    assert.equal(
      pages.pages[1]?.some((item) => item.type === "story"),
      true
    );
  });

  it("has no second page when the first one holds everything", async () => {
    serve(1);
    const pages = await queryClient.fetchInfiniteQuery({
      ...userSubmissionsOptions(ids.slice(0, 50)),
      pages: 2,
    });
    assert.equal(pages.pages.length, 1);
  });
});
