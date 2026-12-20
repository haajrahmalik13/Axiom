/**
 * Turn a photo or PDF the student picks into something the server can send to
 * Claude. Photos are shrunk to at most 1600 px on the long side first, which
 * keeps uploads fast on a phone and uses fewer AI credits. Nothing is stored.
 */
import type { Attachment } from "./studyAI";

export const MAX_BYTES = 8 * 1024 * 1024;
const LONG_SIDE = 1600;

function readAsBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => reject(new Error("That file couldn’t be read."));
    reader.readAsDataURL(blob);
  });
}

export async function toAttachment(file: File): Promise<Attachment> {
  if (file.type === "application/pdf") {
    if (file.size > MAX_BYTES) throw new Error("PDFs can be up to 8 MB.");
    return { media_type: file.type, data: await readAsBase64(file) };
  }
  if (!file.type.startsWith("image/")) throw new Error("Choose a photo or a PDF.");
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (blob) return { media_type: "image/jpeg", data: await readAsBase64(blob) };
  } catch { /* fall back to the original file below */ }
  if (file.size > MAX_BYTES || !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
    throw new Error("That photo couldn’t be prepared. Try a JPEG or PNG.");
  }
  return { media_type: file.type, data: await readAsBase64(file) };
}
