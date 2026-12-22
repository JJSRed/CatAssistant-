import { foreign } from "@/lib/guard";
import { addRoutine, cleanRoutine, deleteRoutine, listRoutines, updateRoutine } from "@/lib/routines";

const BAD = { error: "Need a name and 1-30 steps." };

export async function GET(request: Request) {
  return foreign(request) ?? Response.json(await listRoutines());
}

export async function POST(request: Request) {
  const blocked = foreign(request);
  if (blocked) return blocked;
  const { name, steps } = await request.json().catch(() => ({}));
  const r = cleanRoutine(name, steps);
  return r ? Response.json(await addRoutine(r.name, r.steps)) : Response.json(BAD, { status: 400 });
}

export async function PATCH(request: Request) {
  const blocked = foreign(request);
  if (blocked) return blocked;
  const { id, name, steps } = await request.json().catch(() => ({}));
  const r = cleanRoutine(name, steps);
  if (typeof id !== "string" || !r) return Response.json(BAD, { status: 400 });
  return (await updateRoutine(id, r.name, r.steps)) ? Response.json({ ok: true }) : Response.json({ error: "Not found" }, { status: 404 });
}

export async function DELETE(request: Request) {
  const blocked = foreign(request);
  if (blocked) return blocked;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return Response.json({ error: "Need an id." }, { status: 400 });
  return (await deleteRoutine(id)) ? Response.json({ ok: true }) : Response.json({ error: "Not found" }, { status: 404 });
}
