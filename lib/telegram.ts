import { escapeHtml } from "./extract";

function botToken(): string {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  return token;
}

const api = (method: string) =>
  `https://api.telegram.org/bot${botToken()}/${method}`;

async function telegramPost(
  method: string,
  body: Record<string, unknown>
): Promise<{ ok: boolean; status: number; description?: string }> {
  const res = await fetch(api(method), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let description: string | undefined;
  try {
    const data = (await res.json()) as { description?: string };
    description = data.description;
  } catch {
    /* non-JSON error body */
  }
  return { ok: res.ok, status: res.status, description };
}

/** Plain-text Telegram message (no parse_mode). */
export async function sendTelegramText(chatId: number, text: string): Promise<void> {
  const r = await telegramPost("sendMessage", { chat_id: chatId, text });
  if (!r.ok) {
    throw new Error(
      `Telegram sendMessage failed (${r.status})${r.description ? `: ${r.description}` : ""}`
    );
  }
}

export async function sendChatAction(
  chatId: number,
  action: string = "typing"
): Promise<void> {
  try {
    await telegramPost("sendChatAction", { chat_id: chatId, action });
  } catch {
    /* best-effort only */
  }
}

export interface DownloadedFile {
  buffer: Buffer;
  mimeType: string;
}

function mimeFromPath(filePath: string, fallback?: string): string {
  if (fallback && fallback.startsWith("image/")) return fallback;
  const ext = filePath.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    default:
      return "image/jpeg";
  }
}

/** Download a Telegram file (photo/document) via getFile + file download URL. */
export async function downloadTelegramFile(
  fileId: string,
  fallbackMime?: string
): Promise<DownloadedFile> {
  const metaRes = await fetch(
    `${api("getFile")}?file_id=${encodeURIComponent(fileId)}`
  );
  if (!metaRes.ok) {
    throw new Error(`Telegram getFile failed (${metaRes.status})`);
  }
  const meta = (await metaRes.json()) as {
    result?: { file_path?: string };
  };
  const filePath = meta.result?.file_path;
  if (!filePath) throw new Error("Telegram getFile returned no file_path");

  const fileRes = await fetch(
    `https://api.telegram.org/file/bot${botToken()}/${filePath}`
  );
  if (!fileRes.ok) {
    throw new Error(`Telegram file download failed (${fileRes.status})`);
  }
  const buffer = Buffer.from(await fileRes.arrayBuffer());
  return { buffer, mimeType: mimeFromPath(filePath, fallbackMime) };
}

const videoBlock = (videoPrompt: string) =>
  `🎬 <b>VIDEO PROMPT:</b>\n<pre>${escapeHtml(videoPrompt.slice(0, 2900))}</pre>`;

const captionBlock = (instagramCaption: string) =>
  `📝 <b>INSTAGRAM CAPTION:</b>\n<pre>${escapeHtml(instagramCaption.slice(0, 900))}</pre>`;

/**
 * Send the result to Telegram, mirroring the n8n message:
 * parse_mode=HTML, no attribution, video sliced to 2900 chars, caption to 900.
 * Telegram caps messages at 4096 chars, so fall back to two messages when the
 * combined text is too long or the API rejects the HTML.
 */
export async function sendTelegramMessage(
  chatId: number,
  videoPrompt: string,
  instagramCaption: string
): Promise<void> {
  const combined = `${videoBlock(videoPrompt)}\n\n${captionBlock(instagramCaption)}`;

  if (combined.length <= 4000) {
    const r = await telegramPost("sendMessage", {
      chat_id: chatId,
      text: combined,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    });
    if (r.ok) return;
    // fall through to split / plain retries
  }

  // Split into two messages (HTML).
  const r1 = await telegramPost("sendMessage", {
    chat_id: chatId,
    text: videoBlock(videoPrompt),
    parse_mode: "HTML",
    disable_web_page_preview: true,
  });
  const r2 = await telegramPost("sendMessage", {
    chat_id: chatId,
    text: captionBlock(instagramCaption),
    parse_mode: "HTML",
    disable_web_page_preview: true,
  });
  if (r1.ok && r2.ok) return;

  // Last resort: plain text, no parse_mode (handles HTML-parse 400s).
  await sendTelegramText(
    chatId,
    `🎬 VIDEO PROMPT:\n${videoPrompt.slice(0, 2900)}`
  );
  await sendTelegramText(
    chatId,
    `📝 INSTAGRAM CAPTION:\n${instagramCaption.slice(0, 900)}`
  );
}
