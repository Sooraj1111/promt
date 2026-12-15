import { NextRequest, NextResponse, after } from "next/server";
import { processProductImage } from "@/lib/pipeline";
import {
  downloadTelegramFile,
  sendChatAction,
  sendTelegramMessage,
  sendTelegramText,
} from "@/lib/telegram";

export const runtime = "nodejs";
// Vercel Hobby ceiling — Gemini calls can take 10-40s.
export const maxDuration = 60;

// In-memory dedupe of Telegram update_ids (best-effort: resets on cold start).
const g = globalThis as unknown as { __processedUpdateIds?: Set<number> };
if (!g.__processedUpdateIds) g.__processedUpdateIds = new Set<number>();
const processedUpdateIds = g.__processedUpdateIds;

interface TelegramPhotoSize {
  file_id: string;
  file_unique_id?: string;
  width?: number;
  height?: number;
}

interface TelegramMessage {
  message_id?: number;
  chat?: { id?: number };
  caption?: string;
  photo?: TelegramPhotoSize[];
  document?: { file_id?: string; mime_type?: string };
}

interface TelegramUpdate {
  update_id?: number;
  message?: TelegramMessage;
}

function isAllowedChat(chatId: number): boolean {
  const raw = process.env.ALLOWED_CHAT_IDS?.trim();
  if (!raw) return true; // unset = allow all (matches original n8n behaviour)
  const allowed = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isFinite(n));
  return allowed.includes(chatId);
}

async function handleMessage(message: TelegramMessage): Promise<void> {
  const chatId = message.chat?.id;
  if (typeof chatId !== "number") return;

  if (!isAllowedChat(chatId)) {
    await sendTelegramText(
      chatId,
      "⛔ This bot is not authorised for your chat. Please contact the owner."
    ).catch(() => {});
    return;
  }

  // Prefer the largest photo; fall back to an image document.
  const photo = message.photo?.length
    ? message.photo[message.photo.length - 1]
    : undefined;
  const doc =
    !photo && message.document?.mime_type?.startsWith("image/")
      ? message.document
      : undefined;

  if (!photo && !doc) {
    await sendTelegramText(
      chatId,
      "📸 Please send a product photo with the Meesho/product details in the caption, and I'll generate the reel video prompt + Instagram caption."
    );
    return;
  }

  await sendChatAction(chatId, "typing");

  const fileId = photo?.file_id ?? doc!.file_id!;
  const { buffer, mimeType } = await downloadTelegramFile(
    fileId,
    doc?.mime_type
  );

  const result = await processProductImage({
    imageBuffer: buffer,
    mimeType,
    productDetails: message.caption ?? "",
  });

  await sendTelegramMessage(chatId, result.videoPrompt, result.instagramCaption);
}

export async function POST(req: NextRequest) {
  // 1) Verify Telegram's secret-token header.
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  const headerSecret = req.headers.get("x-telegram-bot-api-secret-token");
  if (!secret || headerSecret !== secret) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = (await req.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  // 2) Dedupe redeliveries.
  const updateId = update.update_id;
  if (typeof updateId === "number") {
    if (processedUpdateIds.has(updateId)) {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    processedUpdateIds.add(updateId);
    if (processedUpdateIds.size > 1000) {
      const oldest = processedUpdateIds.values().next().value;
      if (oldest !== undefined) processedUpdateIds.delete(oldest);
    }
  }

  const message = update.message;
  if (!message) {
    return NextResponse.json({ ok: true });
  }

  const chatId = message.chat?.id;

  // 3) Ack fast; process (download + Gemini + reply) after the response.
  after(async () => {
    try {
      await handleMessage(message);
    } catch (err) {
      console.error(
        "Telegram webhook processing failed:",
        err instanceof Error ? err.message : err
      );
      if (typeof chatId === "number") {
        await sendTelegramText(
          chatId,
          "⚠️ Something went wrong while generating your prompt. Please resend the photo."
        ).catch(() => {});
      }
    }
  });

  return NextResponse.json({ ok: true });
}
