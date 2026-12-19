import { useEffect, useRef, useState } from "react";

type Lens = "user" | "environment";
type Mode = "off" | "loading" | Lens;

export function useWalkCamera() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const generation = useRef(0);
  const [mode, setMode] = useState<Mode>("off");
  const [message, setMessage] = useState("");

  function release() {
    generation.current++;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }
  useEffect(() => release, []);

  async function open(lens: Lens = "environment") {
    const previous = mode === "user" || mode === "environment" ? mode : undefined;
    // iOS may require the previous track to be released before switching.
    release();
    setMode("loading");
    setMessage("");
    const id = generation.current;
    async function connect(facing: Lens, exact: boolean) {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: exact ? { exact: facing } : { ideal: facing }, width: { ideal: 1280 } },
      });
      const el = video.current;
      if (id !== generation.current || !el || document.hidden) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      const track = media.getVideoTracks()[0];
      const actual = track.getSettings().facingMode;
      const front = actual ? actual === "user" : facing === "user";
      track.onended = () => {
        if (generation.current !== id || stream.current !== media) return;
        release();
        setMode("off");
        setMessage("Camera stopped. Try again or use the map.");
      };
      el.srcObject = media;
      await el.play();
      if (id === generation.current) setMode(front ? "user" : "environment");
    }
    try {
      await connect(lens, !!previous);
    } catch (error) {
      if (id !== generation.current) return;
      const blocked = (error as Error)?.name === "NotAllowedError";
      if (previous && !blocked) {
        stream.current?.getTracks().forEach((track) => track.stop());
        try {
          await connect(previous, false);
          if (id === generation.current) setMessage("Couldn’t switch cameras on this device.");
          return;
        } catch {
          if (id !== generation.current) return;
        }
      }
      release();
      setMode("off");
      setMessage(
        blocked
          ? "Camera blocked. Allow it in site settings or use the map."
          : "Camera unavailable. You can still use the map.",
      );
    }
  }
  function close() {
    release();
    setMode("off");
    setMessage("");
  }
  return { video, mode, message, open, close };
}
