"use client";

import { useEffect, useRef, useState } from "react";

interface GenerateResult {
  videoPrompt: string;
  instagramCaption: string;
  videoPromptLength: number;
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          /* clipboard unavailable */
        }
      }}
      className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
    >
      {copied ? "Copied ✓" : `Copy ${label}`}
    </button>
  );
}

export default function GeneratorClient() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GenerateResult | null>(null);
  const objectUrl = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    };
  }, []);

  function onPickFile(f: File | null) {
    setFile(f);
    setError(null);
    if (objectUrl.current) {
      URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = null;
    }
    if (f) {
      const url = URL.createObjectURL(f);
      objectUrl.current = url;
      setPreview(url);
    } else {
      setPreview(null);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Please choose a product image first.");
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const form = new FormData();
      form.append("image", file);
      form.append("details", details);
      if (accessCode) form.append("accessCode", accessCode);

      const res = await fetch("/api/generate", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as Partial<GenerateResult> & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      setResult({
        videoPrompt: data.videoPrompt ?? "",
        instagramCaption: data.instagramCaption ?? "",
        videoPromptLength: data.videoPromptLength ?? (data.videoPrompt?.length ?? 0),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={onSubmit}
        className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-900"
      >
        <div>
          <label className="mb-1 block text-sm font-medium">Product image</label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => onPickFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-neutral-900 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-neutral-700 dark:file:bg-neutral-100 dark:file:text-neutral-900"
          />
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview}
              alt="Selected product"
              className="mt-3 max-h-64 w-auto rounded-lg border border-neutral-200 object-contain dark:border-neutral-800"
            />
          )}
        </div>

        <div>
          <label htmlFor="details" className="mb-1 block text-sm font-medium">
            Product / Meesho details (optional)
          </label>
          <textarea
            id="details"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            rows={4}
            placeholder="Paste the Meesho title, price, material, sizes — anything from the product listing…"
            className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-950"
          />
        </div>

        <div>
          <label htmlFor="accessCode" className="mb-1 block text-sm font-medium">
            Access code (only if required by this deployment)
          </label>
          <input
            id="accessCode"
            type="password"
            value={accessCode}
            onChange={(e) => setAccessCode(e.target.value)}
            className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-950"
            placeholder="Leave blank unless you were told to provide one"
            autoComplete="off"
          />
        </div>

        <button
          type="submit"
          disabled={loading || !file}
          className="w-full rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
        >
          {loading ? "Generating… (Gemini can take up to ~40s)" : "Generate video prompt + caption"}
        </button>
      </form>

      {error && (
        <div className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Video Prompt</h2>
              <CopyButton text={result.videoPrompt} label="prompt" />
            </div>
            <p className="mb-2 text-xs text-neutral-500">
              {result.videoPromptLength} characters
              {result.videoPromptLength > 2000 && (
                <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                  Over the 2,000-char target in the prompt rules
                </span>
              )}
            </p>
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-md bg-neutral-50 p-3 text-xs leading-relaxed dark:bg-neutral-950">
              {result.videoPrompt}
            </pre>
          </section>

          <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Instagram Caption</h2>
              <CopyButton text={result.instagramCaption} label="caption" />
            </div>
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-md bg-neutral-50 p-3 text-xs leading-relaxed dark:bg-neutral-950">
              {result.instagramCaption}
            </pre>
          </section>
        </div>
      )}
    </div>
  );
}
