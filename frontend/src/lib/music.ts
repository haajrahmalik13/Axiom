/**
 * Your own focus music: audio files you add, kept in this browser's IndexedDB.
 * They never go to PETHS Bulletin's server, so they stay private and cost no storage.
 */

export interface Track { id: string; name: string; size: number; added: number }
interface Stored extends Track { blob: Blob }

export const MAX_FILE_MB = 60;
export const MAX_TRACKS = 30;
const DB = "axiom-music";
const STORE = "tracks";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = work(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

/** "lofi_beats-01.mp3" -> "lofi beats 01". */
export function trackName(fileName: string): string {
  const base = fileName.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return base || "Untitled track";
}

/** Which files can be added, and why the others can't. */
export function check(files: { name: string; type: string; size: number }[], existing: number):
  { ok: number[]; problems: string[] } {
  const ok: number[] = [];
  const problems: string[] = [];
  files.forEach((file, index) => {
    if (!file.type.startsWith("audio/")) problems.push(`${file.name} isn't an audio file.`);
    else if (file.size > MAX_FILE_MB * 1024 * 1024) problems.push(`${file.name} is over ${MAX_FILE_MB} MB.`);
    else if (existing + ok.length >= MAX_TRACKS) problems.push(`You can keep up to ${MAX_TRACKS} tracks.`);
    else ok.push(index);
  });
  return { ok, problems: [...new Set(problems)] };
}

export async function list(): Promise<Track[]> {
  const all = await run<Stored[]>("readonly", (s) => s.getAll() as IDBRequest<Stored[]>);
  return all.sort((a, b) => a.added - b.added).map(({ id, name, size, added }) => ({ id, name, size, added }));
}

export async function add(files: File[]): Promise<{ added: number; problems: string[] }> {
  const existing = (await list()).length;
  const { ok, problems } = check(files, existing);
  const now = Date.now();
  for (const [n, index] of ok.entries()) {
    const file = files[index];
    const track: Stored = { id: crypto.randomUUID(), name: trackName(file.name), size: file.size, added: now + n, blob: file };
    await run("readwrite", (s) => s.put(track));
  }
  return { added: ok.length, problems };
}

export async function blob(id: string): Promise<Blob | null> {
  const found = await run<Stored | undefined>("readonly", (s) => s.get(id) as IDBRequest<Stored | undefined>);
  return found?.blob ?? null;
}

export async function remove(id: string): Promise<void> {
  await run("readwrite", (s) => s.delete(id));
}

/** Forget every track (used by "Delete my data"). */
export function clearAll(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB);
    request.onsuccess = () => resolve();
    request.onerror = request.onblocked = () => reject(new Error("Close other tabs and clear site data to finish removing music."));
  });
}
