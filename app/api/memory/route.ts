import { foreign } from "@/lib/guard";
import { cleanFact, deleteMemory, listMemories, updateMemory } from "@/lib/memory";

export async function GET(request: Request) {
  return foreign(request) ?? Response.json(await listMemories());
}

export async function PATCH(request: Request) {
  const blocked = foreign(request);
  if (blocked) return blocked;
  const { id, text } = await request.json().catch(() => ({}));
  const fact = cleanFact(text);
  if (typeof id !== "string" || !fact) return Response.json({ error: "Need an id and 1-300 characters of text." }, { status: 400 });
  return (await updateMemory(id, fact)) ? Response.json({ ok: true }) : Response.json({ error: "Not found" }, { status: 404 });
}

export async function DELETE(request: Request) {
  const blocked = foreign(request);
  if (blocked) return blocked;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return Response.json({ error: "Need an id." }, { status: 400 });
  return (await deleteMemory(id)) ? Response.json({ ok: true }) : Response.json({ error: "Not found" }, { status: 404 });
}
