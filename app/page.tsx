import GeneratorClient from "@/components/GeneratorClient";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10">
      <header className="mb-6 text-center">
        <h1 className="text-2xl font-bold tracking-tight">
          Prompt Only — Reel Prompt Generator
        </h1>
        <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
          Upload a product photo (optionally with Meesho details) to generate a
          10-second UGC Reel video prompt with a Devanagari voiceover transcript,
          plus a Hinglish Instagram caption. The same flow runs on Telegram via
          your bot — this page is for direct web use/testing.
        </p>
      </header>
      <GeneratorClient />
      <footer className="mt-8 text-center text-xs text-neutral-400">
        Replacement for the n8n “prompt only” workflow · Powered by Gemini
      </footer>
    </main>
  );
}
