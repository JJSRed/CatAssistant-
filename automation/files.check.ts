// Self-check for lib/files.ts safety rules. Run from the project root: node automation/files.check.ts
// Uses a throwaway folder and settings file; restores data/settings.json afterwards.
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { addFolder, listFiles, readText } from "../lib/files.ts";

const SETTINGS = path.join(process.cwd(), "data", "settings.json");
const backup = await readFile(SETTINGS, "utf8").catch(() => null);
const root = await mkdtemp(path.join(tmpdir(), "swell-check-"));
const shared = path.join(root, "shared");
await mkdir(path.join(shared, "sub"), { recursive: true });
await writeFile(path.join(shared, "notes.txt"), "hello");
await writeFile(path.join(shared, ".env"), "KEY=x");
await writeFile(path.join(shared, "my-passwords.txt"), "x");
await writeFile(path.join(root, "outside.txt"), "nope");

// Minimal real PDF (offsets computed) and .docx (zip via jszip, a mammoth dependency).
const objs = [
  "<</Type/Catalog/Pages 2 0 R>>",
  "<</Type/Pages/Kids[3 0 R]/Count 1>>",
  "<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 100]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
  "<</Length 39>>stream\nBT /F1 18 Tf 20 40 Td (hello pdf) Tj ET\nendstream",
  "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
];
let pdf = "%PDF-1.4\n";
const offs = objs.map((o, i) => { const at = pdf.length; pdf += `${i + 1} 0 obj${o}endobj\n`; return at; });
const xref = pdf.length;
pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
pdf += `trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
await writeFile(path.join(shared, "doc.pdf"), pdf, "latin1");

const { default: JSZip } = await import("jszip");
const zip = new JSZip();
zip.file("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
zip.file("_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
zip.file("word/document.xml", '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>hello word</w:t></w:r></w:p></w:body></w:document>');
await writeFile(path.join(shared, "doc.docx"), await zip.generateAsync({ type: "nodebuffer" }));
await writeFile(path.join(shared, "broken.pdf"), "not a pdf");

try {
  await writeFile(SETTINGS, JSON.stringify({ folders: [] }));
  await addFolder(shared);

  const list = await listFiles(shared);
  assert.match(list, /notes\.txt/);
  assert.doesNotMatch(list, /\.env|passwords/i, "secret files must be hidden");

  assert.equal((await readText(path.join(shared, "notes.txt"))).text, "hello");
  assert.match(list, /doc\.pdf/);
  assert.match(list, /doc\.docx/);
  assert.match((await readText(path.join(shared, "doc.pdf"))).text, /hello pdf/);
  assert.match((await readText(path.join(shared, "doc.docx"))).text, /hello word/);
  await assert.rejects(readText(path.join(shared, "broken.pdf")), /Couldn't read broken\.pdf/);
  await assert.rejects(readText(path.join(shared, ".env")), /Not allowed|Only text/);
  await assert.rejects(readText(path.join(shared, "my-passwords.txt")), /Not allowed/);
  await assert.rejects(readText("\\\\attacker\\share\\x.txt"), /network or device/, "UNC refused before any disk access");
  await assert.rejects(readText("//attacker/share/x.txt"), /network or device/);
  await assert.rejects(addFolder("\\\\attacker\\share"), /Network and device/);
  await assert.rejects(readText(path.join(shared, "..", "outside.txt")), /outside/, "'..' must not escape");
  await assert.rejects(readText(path.join(root, "outside.txt")), /outside/);
  await assert.rejects(addFolder(path.parse(root).root), /whole drive/);
  console.log("OK: file access rules hold.");
} finally {
  if (backup === null) await rm(SETTINGS, { force: true });
  else await writeFile(SETTINGS, backup);
  await rm(root, { recursive: true, force: true });
}
