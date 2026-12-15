import { describe, expect, it } from "vitest";
import { escapeHtml, extractBlock, stripCodeFences } from "../lib/extract";
import { buildGeminiPrompt, GEMINI_SYSTEM_PROMPT } from "../lib/prompt";
import { resolveGeminiModel } from "../lib/gemini";

const SAMPLE = `<VIDEO_PROMPT>
Use the attached image as the exact reference. alpha video prompt
</VIDEO_PROMPT>

<INSTAGRAM_CAPTION>
beta caption — LINK comment karo 👇
#perfume
</INSTAGRAM_CAPTION>`;

describe("extractBlock", () => {
  it("extracts the video prompt block", () => {
    expect(extractBlock(SAMPLE, "VIDEO_PROMPT")).toContain("alpha video prompt");
  });

  it("instagram_caption is not video prompt (n8n bug regression)", () => {
    const video = extractBlock(SAMPLE, "VIDEO_PROMPT");
    const caption = extractBlock(SAMPLE, "INSTAGRAM_CAPTION");
    // The old n8n node used the VIDEO_PROMPT regex for BOTH fields:
    expect(caption).not.toBe(video);
    expect(caption).toContain("beta caption");
    expect(caption).not.toContain("alpha");
  });

  it("is case-insensitive on tags", () => {
    const lower = SAMPLE.replace(/VIDEO_PROMPT/g, "video_prompt");
    expect(extractBlock(lower, "VIDEO_PROMPT")).toContain("alpha");
  });

  it("handles surrounding markdown code fences", () => {
    const fenced = "```xml\n" + SAMPLE + "\n```";
    expect(extractBlock(fenced, "VIDEO_PROMPT")).toContain("alpha");
    expect(extractBlock(fenced, "INSTAGRAM_CAPTION")).toContain("beta");
  });

  it("returns empty string when a block is missing", () => {
    expect(extractBlock("<VIDEO_PROMPT>only video</VIDEO_PROMPT>", "INSTAGRAM_CAPTION")).toBe("");
    expect(extractBlock("no blocks at all", "VIDEO_PROMPT")).toBe("");
  });

  it("stripCodeFences leaves plain text unchanged", () => {
    expect(stripCodeFences("  plain text  ")).toBe("plain text");
  });
});

describe("escapeHtml", () => {
  it("escapes &, <, > in the right order", () => {
    expect(escapeHtml("<a & b>")).toBe("&lt;a &amp; b&gt;");
    expect(escapeHtml("a < b & c > d")).toBe("a &lt; b &amp; c &gt; d");
  });
});

describe("resolveGeminiModel", () => {
  it("migrates the retired gemini-2.5-flash to the lite model", () => {
    expect(resolveGeminiModel("gemini-2.5-flash")).toBe("gemini-3.5-flash-lite");
    expect(resolveGeminiModel(" gemini-2.5-flash ")).toBe("gemini-3.5-flash-lite");
  });

  it("defaults to the lite model when unset/empty", () => {
    expect(resolveGeminiModel(undefined)).toBe("gemini-3.5-flash-lite");
    expect(resolveGeminiModel(null)).toBe("gemini-3.5-flash-lite");
    expect(resolveGeminiModel("")).toBe("gemini-3.5-flash-lite");
  });

  it("respects an explicit non-retired model", () => {
    expect(resolveGeminiModel("gemini-3.5-flash-lite")).toBe("gemini-3.5-flash-lite");
    expect(resolveGeminiModel("some-other-model")).toBe("some-other-model");
  });
});

describe("buildGeminiPrompt", () => {
  it("inserts product details where the n8n caption placeholder was", () => {
    const out = buildGeminiPrompt("perfume, price 499, 100ml");
    expect(out).toContain("perfume, price 499, 100ml");
    expect(out).not.toContain("{{ $json");
    expect(out.startsWith("=")).toBe(false);
  });

  it("falls back to a no-details note when empty", () => {
    expect(buildGeminiPrompt("")).toContain("(no product details provided)");
    expect(buildGeminiPrompt(null)).toContain("(no product details provided)");
  });

  it("keeps the critical verbatim rules intact", () => {
    expect(GEMINI_SYSTEM_PROMPT).toContain("STRICTLY under 2,000 characters");
    expect(GEMINI_SYSTEM_PROMPT).toContain("26–30 words");
    expect(GEMINI_SYSTEM_PROMPT).toContain("<VIDEO_PROMPT>");
    expect(GEMINI_SYSTEM_PROMPT).toContain("<INSTAGRAM_CAPTION>");
    expect(GEMINI_SYSTEM_PROMPT).toContain("{{ $json.message.caption }}");
  });
});
