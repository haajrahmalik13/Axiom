import { createWorker, OEM, PSM, type Worker } from "tesseract.js";
import workerPath from "tesseract.js/dist/worker.min.js?url";
import corePath from "tesseract.js-core/tesseract-core-lstm.wasm.js?url";
import model from "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url";
import { reader, roomOnSign } from "./sign";

// Loaded on the first scan only. All assets come from the app's own origin.
// One reader is kept while the walk is open, so later scans skip reloading
// about 7 MB of code and English data. Leaving the walk closes it.
let shared: Promise<Worker> | null = null;

function open() {
  if (!shared) {
    const langPath = new URL(".", new URL(model, window.location.href)).href;
    shared = createWorker("eng", OEM.LSTM_ONLY, {
      langPath,
      workerPath,
      corePath,
      workerBlobURL: false,
      cacheMethod: "none",
      errorHandler: () => {
        /* The rejected recognition promise is handled by the scanner. */
      },
    }).then(async (worker) => {
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE, user_defined_dpi: "150" });
      return worker;
    });
    shared.catch(() => (shared = null));
  }
  return shared;
}

function close() {
  const current = shared;
  shared = null;
  void current?.then((worker) => worker.terminate()).catch(() => {});
}
reader.close = close;

export async function readSign(crop: HTMLCanvasElement, signal: AbortSignal) {
  signal.throwIfAborted();
  // Tesseract can't cancel one recognition, so cancelling ends the reader.
  signal.addEventListener("abort", close, { once: true });
  try {
    const worker = await open();
    signal.throwIfAborted();
    const { data: result } = await worker.recognize(crop);
    signal.throwIfAborted();
    return roomOnSign(result.text, result.confidence);
  } catch (error) {
    if (!signal.aborted) close(); // a broken reader is rebuilt on the next scan
    throw error;
  } finally {
    signal.removeEventListener("abort", close);
  }
}
