import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";

// What the assistant remembers about the user. Stays on this PC in data/memory.json (git-ignored).
export type Memory = { id: string; text: string; savedAt: string };

const FILE = path.join(process.cwd(), "data", "memory.json");
export const MAX_FACT = 300;

export async function listMemories(): Promise<Memory[]> {
  try {
    return JSON.parse(await readFile(FILE, "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e; // a corrupt file must not be silently replaced by an empty list
  }
}

async function save(all: Memory[]) {
  await mkdir(path.dirname(FILE), { recursive: true });
  await writeFile(FILE, JSON.stringify(all, null, 2));
}

export function cleanFact(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const t = text.trim().replace(/\s+/g, " ");
  return t && t.length <= MAX_FACT ? t : null;
}

export async function addMemory(text: string): Promise<Memory> {
  const all = await listMemories();
  const same = all.find((m) => m.text.toLowerCase() === text.toLowerCase());
  if (same) return same;
  const m = { id: randomUUID(), text, savedAt: new Date().toISOString() };
  await save([...all, m]);
  return m;
}

export async function updateMemory(id: string, text: string): Promise<boolean> {
  const all = await listMemories();
  const m = all.find((x) => x.id === id);
  if (!m) return false;
  m.text = text;
  await save(all);
  return true;
}

export async function deleteMemory(id: string): Promise<boolean> {
  const all = await listMemories();
  const rest = all.filter((m) => m.id !== id);
  if (rest.length === all.length) return false;
  await save(rest);
  return true;
}
