#!/usr/bin/env node
/**
 * Register / inspect / delete the Telegram webhook for this app.
 *
 * Usage:
 *   node scripts/set-telegram-webhook.mjs https://your-app.vercel.app/api/telegram/webhook
 *   node scripts/set-telegram-webhook.mjs --info
 *   node scripts/set-telegram-webhook.mjs --delete
 *
 * Env: TELEGRAM_BOT_TOKEN (required), TELEGRAM_WEBHOOK_SECRET (required for set).
 */
const args = process.argv.slice(2);
const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();

if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is not set (in env or .env.local via your shell).");
  process.exit(1);
}

const api = (m) => `https://api.telegram.org/bot${token}/${m}`;

async function call(method, body) {
  const res = await fetch(api(method), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  console.log(JSON.stringify(data, null, 2));
  if (!res.ok || data.ok === false) process.exit(1);
  return data;
}

if (args.includes("--info")) {
  await call("getWebhookInfo");
} else if (args.includes("--delete")) {
  await call("deleteWebhook", { drop_pending_updates: false });
} else {
  const url = args.find((a) => !a.startsWith("-"));
  if (!url) {
    console.error(
      "Usage: node scripts/set-telegram-webhook.mjs <https://your-app.vercel.app/api/telegram/webhook>"
    );
    process.exit(1);
  }
  if (!secret) {
    console.error("TELEGRAM_WEBHOOK_SECRET is not set.");
    process.exit(1);
  }
  await call("setWebhook", {
    url,
    secret_token: secret,
    allowed_updates: ["message"],
    drop_pending_updates: false,
  });
}
