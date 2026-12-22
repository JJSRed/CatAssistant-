import { mkdir, readdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import mammoth from "mammoth";
import { extractText } from "unpdf";

// Read-only file access for the assistant, limited to folders the user picked (data/settings.json).
const SETTINGS = path.join(process.cwd(), "data", "settings.json");
const MAX_CHARS = 12000;
const MAX_ENTRIES = 200;
const PLAIN = [".txt", ".md", ".csv", ".json", ".log", ".html", ".xml", ".yml", ".yaml", ".ini", ".js", ".ts", ".tsx", ".py", ".css"];
const TEXT = new Set([...PLAIN, ".pdf", ".docx"]);
const MAX_DOC_BYTES = 25 * 1024 * 1024; // bigger PDFs/Word files take too long to parse on this laptop
// Never shown or read, even inside an allowed folder.
const SECRET = /(^|[\\/])(\.env[^\\/]*|\.ssh|\.gnupg|id_rsa[^\\/]*|[^\\/]*\.(pem|key|pfx|p12|kdbx))$|credential|secret|password|passwd|token/i;
const SKIP_DIRS = new Set(["node_modules", ".git", ".next", "AppData", "$RECYCLE.BIN"]);

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase(); // Windows paths ignore case

export async function listFolders(): Promise<string[]> {
  try {
    return JSON.parse(await readFile(SETTINGS, "utf8")).folders ?? [];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

async function saveFolders(folders: string[]) {
  await mkdir(path.dirname(SETTINGS), { recursive: true });
  await writeFile(SETTINGS, JSON.stringify({ folders }, null, 2));
}

// Network shares (\\server\share) and device paths (\\?\, \\.\) make Windows connect out before any check runs.
const UNC = /^[\\/]{2}/;

export async function addFolder(p: unknown): Promise<string> {
  if (typeof p !== "string" || !p.trim()) throw new Error("Pick a folder.");
  if (UNC.test(p.trim())) throw new Error("Network and device paths aren't supported. Pick a folder on this PC.");
  const real = await realpath(p.trim()).catch(() => { throw new Error("That folder doesn't exist."); });
  if (!(await stat(real)).isDirectory()) throw new Error("That's a file, not a folder.");
  if (path.parse(real).root === real) throw new Error("A whole drive is too much. Pick a folder inside it.");
  if (SECRET.test(real)) throw new Error("That folder looks private, so Swell won't read it.");
  const all = await listFolders();
  if (!all.some((f) => same(f, real))) await saveFolders([...all, real]);
  return real;
}

export async function removeFolder(p: string) {
  await saveFolders((await listFolders()).filter((f) => !same(f, p)));
}

const insideAny = (x: string, folders: string[]) => folders.some((f) => {
  const rel = path.relative(f.toLowerCase(), x.toLowerCase());
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
});

// Refuses network/device paths before touching the disk, then resolves links and checks the real path.
// (No text-only containment check: Windows short names like JOSHUA~1 would wrongly fail it.)
async function allowed(p: unknown): Promise<string> {
  if (typeof p !== "string" || !p.trim()) throw new Error("No path given.");
  const resolved = path.resolve(p.trim());
  if (UNC.test(p.trim()) || UNC.test(resolved)) throw new Error(`Not allowed: ${p} is a network or device path.`);
  const folders = await listFolders();
  const real = await realpath(resolved).catch(() => { throw new Error(`Not found: ${p}`); });
  if (!insideAny(real, folders)) throw new Error(`Not allowed: ${p} is outside the folders the user shared.`);
  if (SECRET.test(real)) throw new Error(`Not allowed: ${p} looks private.`);
  return real;
}

export async function listFiles(p: unknown): Promise<string> {
  const dir = await allowed(p);
  const entries = (await readdir(dir, { withFileTypes: true }))
    .filter((e) => !SECRET.test(e.name) && !(e.isDirectory() && SKIP_DIRS.has(e.name)))
    .filter((e) => e.isDirectory() || TEXT.has(path.extname(e.name).toLowerCase()));
  const lines = entries.slice(0, MAX_ENTRIES).map((e) => path.join(dir, e.name) + (e.isDirectory() ? "\\" : ""));
  if (entries.length > MAX_ENTRIES) lines.push(`…and ${entries.length - MAX_ENTRIES} more`);
  return lines.length ? lines.join("\n") : "No readable files here (only text, Word and PDF files are shown).";
}

// Plain text, Word (.docx) or PDF, as text. Scanned PDFs have no text layer and come back empty.
async function toText(file: string, ext: string): Promise<string> {
  if (ext !== ".pdf" && ext !== ".docx") return readFile(file, "utf8");
  if ((await stat(file)).size > MAX_DOC_BYTES) throw new Error("That file is over 25 MB, too big to read.");
  const buf = await readFile(file);
  try {
    const text = ext === ".pdf"
      ? (await extractText(new Uint8Array(buf), { mergePages: true })).text
      : (await mammoth.extractRawText({ buffer: buf })).value;
    return text.trim() || "[No text found. It may be a scanned image, which Swell can't read yet.]";
  } catch {
    throw new Error(`Couldn't read ${path.basename(file)}. It may be damaged or password-protected.`);
  }
}

export async function readText(p: unknown): Promise<{ file: string; text: string }> {
  const file = await allowed(p);
  const ext = path.extname(file).toLowerCase();
  if (!TEXT.has(ext)) throw new Error("Only text, Word (.docx) and PDF files can be read.");
  const text = await toText(file, ext);
  return { file, text: text.length > MAX_CHARS ? text.slice(0, MAX_CHARS) + `\n[…cut: first ${MAX_CHARS} of ${text.length} characters]` : text };
}
