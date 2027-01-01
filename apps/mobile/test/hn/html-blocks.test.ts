import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getBlocks } from "@/lib/html/blocks";

describe("getBlocks", () => {
  it("splits paragraphs on <p>", () => {
    const blocks = getBlocks("one<p>two");
    assert.deepEqual(blocks, [
      { kind: "paragraph", spans: [{ type: "text", content: "one" }] },
      { kind: "paragraph", spans: [{ type: "text", content: "two" }] },
    ]);
  });

  it("turns a leading > into a quote without the marker", () => {
    const blocks = getBlocks("&gt; quoted<p>reply");
    assert.deepEqual(blocks[0], {
      kind: "quote",
      spans: [{ type: "text", content: "quoted" }],
    });
    assert.equal(blocks[1]?.kind, "paragraph");
  });

  it("linkifies bare urls and keeps anchor urls", () => {
    const blocks = getBlocks(
      `see https://a.dev/x. and <a href="https://b.dev">b</a>`
    );
    const spans = blocks[0]?.kind === "paragraph" ? blocks[0].spans : [];
    assert.deepEqual(
      spans.filter((span) => span.type === "link"),
      [
        { type: "link", content: "https://a.dev/x", url: "https://a.dev/x" },
        { type: "link", content: "b", url: "https://b.dev" },
      ]
    );
  });

  it("makes multi-line code a block and inline code a span", () => {
    const blocks = getBlocks("<pre><code>a\nb\n</code></pre>x <code>y</code>");
    assert.deepEqual(blocks[0], { kind: "code", content: "a\nb" });
    assert.equal(blocks[1]?.kind, "paragraph");
  });

  it("keeps a list of links, one per paragraph, as separate paragraphs", () => {
    const link = (name: string) => `<a href="https://${name}.dev">${name}</a>`;
    assert.deepEqual(
      getBlocks(`${link("a")}<p>${link("b")}<p>${link("c")}`),
      ["a", "b", "c"].map((name) => ({
        kind: "paragraph",
        spans: [{ type: "link", content: name, url: `https://${name}.dev` }],
      }))
    );
  });

  it("keeps the space between two links", () => {
    const [block] = getBlocks(
      `<a href="https://a.dev">a</a> <a href="https://b.dev">b</a>`
    );
    assert.deepEqual(
      block.kind === "paragraph" && block.spans.map((span) => span.content),
      ["a", " ", "b"]
    );
  });

  it("drops whitespace after the last link", () => {
    assert.deepEqual(getBlocks(`<a href="https://a.dev">a</a><p> \n`), [
      {
        kind: "paragraph",
        spans: [{ type: "link", content: "a", url: "https://a.dev" }],
      },
    ]);
  });

  it("adds no blank paragraph between inline code and a code block", () => {
    assert.deepEqual(
      getBlocks("<code>ls</code><p><pre><code>a\nb\n</code></pre>"),
      [
        { kind: "paragraph", spans: [{ type: "code", content: "ls" }] },
        { kind: "code", content: "a\nb" },
      ]
    );
  });

  it("returns the same array for the same html", () => {
    assert.equal(getBlocks("cached"), getBlocks("cached"));
  });
});
