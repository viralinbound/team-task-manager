import { NextResponse } from "next/server";
import { apiAuth } from "@/lib/api-auth";

/** GET /api/v1/projects — every project with its columns. */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await apiAuth(req);
  if (auth instanceof NextResponse) return auth;
  const [{ data: boards, error }, { data: lists }, { data: clients }] = await Promise.all([
    auth.db.from("boards").select("id,name,client_id,status,start_date,due_date,created_at").order("created_at"),
    auth.db.from("lists").select("id,board_id,name,kind,position").order("position"),
    auth.db.from("clients").select("id,name"),
  ]);
  if (error) return NextResponse.json({ error: "Couldn't read projects." }, { status: 500 });
  const clientName = new Map((clients ?? []).map((c) => [c.id, c.name]));
  return NextResponse.json({
    projects: (boards ?? []).map((b) => ({
      id: b.id,
      name: b.name,
      client: b.client_id ? { id: b.client_id, name: clientName.get(b.client_id) ?? null } : null,
      status: b.status,
      start_date: b.start_date,
      due_date: b.due_date,
      columns: (lists ?? []).filter((l) => l.board_id === b.id).map((l) => ({ id: l.id, name: l.name, kind: l.kind })),
    })),
  });
}
