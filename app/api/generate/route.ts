import { NextRequest, NextResponse } from "next/server";
import { processProductImage } from "@/lib/pipeline";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(req: NextRequest) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data with an image file." },
      { status: 400 }
    );
  }

  // Optional access-code gate (only enforced when APP_ACCESS_CODE is set).
  const requiredCode = process.env.APP_ACCESS_CODE?.trim();
  if (requiredCode) {
    const provided =
      (form.get("accessCode") as string | null) ||
      req.headers.get("x-app-access-code") ||
      "";
    if (provided !== requiredCode) {
      return NextResponse.json(
        { error: "Invalid or missing access code." },
        { status: 401 }
      );
    }
  }

  // Duck-type the upload instead of `instanceof File`: the global `File`
  // constructor only exists in Node >= 20, and this threw ReferenceError
  // (HTTP 500) on Node 18. FormData file entries expose arrayBuffer/size/type.
  const rawImage = form.get("image");
  const image = rawImage as File | null;
  if (
    !image ||
    typeof image === "string" ||
    typeof image.arrayBuffer !== "function" ||
    typeof image.size !== "number" ||
    typeof image.type !== "string"
  ) {
    return NextResponse.json(
      { error: "No image file provided (field name: image)." },
      { status: 400 }
    );
  }
  if (!ALLOWED_MIME.has(image.type)) {
    return NextResponse.json(
      { error: `Unsupported image type "${image.type}". Use JPEG, PNG, or WebP.` },
      { status: 400 }
    );
  }
  if (image.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Image is too large (max 10 MB)." },
      { status: 400 }
    );
  }

  const details = (form.get("details") as string | null) ?? "";

  try {
    const buffer = Buffer.from(await image.arrayBuffer());
    const result = await processProductImage({
      imageBuffer: buffer,
      mimeType: image.type,
      productDetails: details,
    });
    return NextResponse.json(result);
  } catch (err) {
    console.error(
      "Generate failed:",
      err instanceof Error ? err.message : err
    );
    const message =
      err instanceof Error && err.message
        ? err.message
        : "Generation failed. Please try again.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
