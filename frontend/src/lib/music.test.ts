import { describe, expect, it } from "vitest";
import { MAX_FILE_MB, MAX_TRACKS, check, trackName } from "./music";

const MB = 1024 * 1024;

describe("your focus music", () => {
  it("names a track from its file name", () => {
    expect(trackName("lofi_beats-01.mp3")).toBe("lofi beats 01");
    expect(trackName("Rain on a Tin Roof.m4a")).toBe("Rain on a Tin Roof");
    expect(trackName(".mp3")).toBe("Untitled track");
  });

  it("takes audio files and explains the ones it can't", () => {
    const { ok, problems } = check([
      { name: "calm.mp3", type: "audio/mpeg", size: 4 * MB },
      { name: "notes.pdf", type: "application/pdf", size: MB },
      { name: "album.wav", type: "audio/wav", size: (MAX_FILE_MB + 1) * MB },
    ], 0);
    expect(ok).toEqual([0]);
    expect(problems).toEqual(["notes.pdf isn't an audio file.", `album.wav is over ${MAX_FILE_MB} MB.`]);
  });

  it("stops at the track limit, and says so once", () => {
    const song = { name: "a.mp3", type: "audio/mpeg", size: MB };
    const { ok, problems } = check([song, song, song], MAX_TRACKS - 1);
    expect(ok).toEqual([0]);
    expect(problems).toEqual([`You can keep up to ${MAX_TRACKS} tracks.`]);
  });
});
