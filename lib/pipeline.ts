import { extractBlock } from "./extract";
import { callGemini } from "./gemini";

export interface PipelineInput {
  imageBuffer: Buffer;
  mimeType: string;
  /** Meesho/product details from the Telegram caption or web form. */
  productDetails?: string | null;
}

export interface PipelineResult {
  videoPrompt: string;
  instagramCaption: string;
  videoPromptLength: number;
}

/**
 * Shared orchestrator used by BOTH the Telegram webhook and /api/generate:
 * image → Gemini → extract <VIDEO_PROMPT> + <INSTAGRAM_CAPTION>.
 */
export async function processProductImage(
  input: PipelineInput
): Promise<PipelineResult> {
  const raw = await callGemini({
    imageBuffer: input.imageBuffer,
    mimeType: input.mimeType,
    productDetails: input.productDetails,
  });

  const videoPrompt = extractBlock(raw, "VIDEO_PROMPT");
  // BUG FIX: the n8n node extracted the caption with the VIDEO_PROMPT regex.
  const instagramCaption = extractBlock(raw, "INSTAGRAM_CAPTION");

  if (!videoPrompt) {
    throw new Error(
      "Gemini did not return a <VIDEO_PROMPT> block. Please resend the photo."
    );
  }

  return {
    videoPrompt,
    instagramCaption,
    videoPromptLength: videoPrompt.length,
  };
}
