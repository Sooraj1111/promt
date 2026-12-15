export type BlockTag = "VIDEO_PROMPT" | "INSTAGRAM_CAPTION";

/** Strip wrapping markdown code fences (``` or ```xml) if the model added them. */
export function stripCodeFences(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^```[a-zA-Z0-9_-]*\s*([\s\S]*?)\s*```$/);
  return match ? match[1].trim() : trimmed;
}

/**
 * Extract one XML block from the Gemini response.
 *
 * BUG FIX vs. the original n8n "Extract Prompt" node: there, BOTH
 * `video_prompt` and `instagram_caption` used the <VIDEO_PROMPT> regex,
 * so the caption sent on Telegram was just a copy of the video prompt.
 * Here each field must be extracted with its own tag:
 *   video_prompt      <- extractBlock(text, "VIDEO_PROMPT")
 *   instagram_caption <- extractBlock(text, "INSTAGRAM_CAPTION")
 */
export function extractBlock(text: string, tag: BlockTag): string {
  const cleaned = stripCodeFences(text);
  const m = cleaned.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "i"));
  return (m?.[1] ?? "").trim();
}

/** Escape &, <, > for Telegram parse_mode=HTML (order matters: & first). */
export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
