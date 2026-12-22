import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";

// Tasks Swell learned with the user, as text steps only (no screenshots). data/routines.json, git-ignored.
export type Routine = { id: string; name: string; steps: string[]; savedAt: string };

const FILE = path.join(process.cwd(), "data", "routines.json");
const MAX_STEPS = 30;

export async function listRoutines(): Promise<Routine[]> {
  try {
    return JSON.parse(await readFile(FILE, "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e; // a corrupt file must not be silently replaced by an empty list
  }
}

async function save(all: Routine[]) {
  await mkdir(path.dirname(FILE), { recursive: true });
  await writeFile(FILE, JSON.stringify(all, null, 2));
}

// One line of plain text: no control characters, single spaces, capped.
export const cleanLine = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\p{Cc}\u2028\u2029]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

// Returns null unless there is a name and 1-30 non-empty steps.
export function cleanRoutine(name: unknown, steps: unknown): { name: string; steps: string[] } | null {
  const n = cleanLine(name, 80);
  const s = Array.isArray(steps) ? steps.map((x) => cleanLine(x, 200)).filter(Boolean) : [];
  return n && s.length && s.length <= MAX_STEPS ? { name: n, steps: s } : null;
}

export async function addRoutine(name: string, steps: string[]): Promise<Routine> {
  const r = { id: randomUUID(), name, steps, savedAt: new Date().toISOString() };
  await save([...(await listRoutines()), r]);
  return r;
}

export async function updateRoutine(id: string, name: string, steps: string[]): Promise<boolean> {
  const all = await listRoutines();
  const r = all.find((x) => x.id === id);
  if (!r) return false;
  Object.assign(r, { name, steps });
  await save(all);
  return true;
}

export async function deleteRoutine(id: string): Promise<boolean> {
  const all = await listRoutines();
  const rest = all.filter((r) => r.id !== id);
  if (rest.length === all.length) return false;
  await save(rest);
  return true;
}
