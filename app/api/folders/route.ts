import { addFolder, listFolders, removeFolder } from "@/lib/files";
import { foreign } from "@/lib/guard";

export async function GET(request: Request) {
  return foreign(request) ?? Response.json(await listFolders());
}

export async function POST(request: Request) {
  const blocked = foreign(request);
  if (blocked) return blocked;
  const { path } = await request.json().catch(() => ({}));
  try {
    return Response.json({ folder: await addFolder(path) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const blocked = foreign(request);
  if (blocked) return blocked;
  const p = new URL(request.url).searchParams.get("path");
  if (!p) return Response.json({ error: "Need a path." }, { status: 400 });
  await removeFolder(p);
  return Response.json({ ok: true });
}
