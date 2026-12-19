import { byId } from "./school";

// The sign reader (readSign.ts) is loaded on demand. It registers its close
// here, so the walk page can shut it without downloading it.
export const reader = { close: () => {} };

// Only propose a single known room number, never act on it without confirmation.
export function roomOnSign(text: string, confidence: number) {
  if (!(confidence >= 55)) return;
  const match = /^(?:(?:ROOM|RM)\.?\s*)?#?\s*([12]\d{2}\s*A?)$/.exec(text.trim().toUpperCase());
  return match ? byId.get(match[1].replace(/\s/g, "")) : undefined;
}

// Match object-fit: cover so only the framed portion of the camera is read.
export function cropSign(video: HTMLVideoElement, frame: HTMLElement) {
  const view = video.getBoundingClientRect(),
    crop = frame.getBoundingClientRect();
  const scale = Math.max(view.width / video.videoWidth, view.height / video.videoHeight);
  if (!video.videoWidth || !view.width || !crop.width) throw new Error("Camera is starting");
  const x = video.videoWidth / 2 + (crop.left - view.left - view.width / 2) / scale;
  const y = video.videoHeight / 2 + (crop.top - view.top - view.height / 2) / scale;
  const canvas = document.createElement("canvas");
  canvas.width = 540;
  canvas.height = Math.round((canvas.width * crop.height) / crop.width);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(video, x, y, crop.width / scale, crop.height / scale, 0, 0, canvas.width, canvas.height);
  return canvas;
}
