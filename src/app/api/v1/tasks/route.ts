import { NextResponse } from "next/server";
import { z } from "zod";
import { apiAuth, isUuid } from "@/lib/api-auth";

/**
 * GET  /api/v1/tasks?project=<id>&open=true&limit=100  — list tasks
 * POST /api/v1/tasks                                    — create a task
 *   { "project": "<id>", "title": "...", "description"?, "column"? (id), "due"? (YYYY-MM-DD),
 *     "priority"? (urgent|high|medium|low), "assignee_emails"? [..], "client_visible"? bool }
 */
export const dynamic = "force-dynamic";

const Create = z.object({
  project: z.string().refine(isUuid, "project must be a project id"),
  title: z.string().trim().min(1).max(300),
  description: z.string().max(20000).optional(),
  column: z.string().refine(isUuid, "column must be a column id").optional(),
  due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  priority: z.enum(["urgent", "high", "medium", "low"]).optional(),
  assignee_emails: z.array(z.string().email()).max(20).optional(),
  client_visible: z.boolean().optional(),
});

export async function GET(req: Request) {
  const auth = await apiAuth(req);
  if (auth instanceof NextResponse) return auth;
  const url = new URL(req.url);
  const project = url.searchParams.get("project");
  const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit")) || 100));
  if (project && !isUuid(project)) return NextResponse.json({ error: "project must be a project id" }, { status: 400 });

  let q = auth.db.from("cards").select("id,board_id,list_id,title,description,due,start,priority,assignee_ids,client_visible,archived,created_at").eq("archived", false).order("created_at", { ascending: false }).limit(limit);
  if (project) q = q.eq("board_id", project);
  const [{ data: cards, error }, { data: lists }, { data: people }] = await Promise.all([q, auth.db.from("lists").select("id,name,kind"), auth.db.from("profiles").select("id,name,email")]);
  if (error) return NextResponse.json({ error: "Couldn't read tasks." }, { status: 500 });
  const list = new Map((lists ?? []).map((l) => [l.id, l]));
  const person = new Map((people ?? []).map((p) => [p.id, p]));
  const onlyOpen = url.searchParams.get("open") === "true";
  return NextResponse.json({
    tasks: (cards ?? [])
      .filter((c) => !onlyOpen || list.get(c.list_id)?.kind !== "done")
      .map((c) => ({
        id: c.id,
        project: c.board_id,
        column: { id: c.list_id, name: list.get(c.list_id)?.name ?? null },
        done: list.get(c.list_id)?.kind === "done",
        title: c.title,
        description: c.description,
        start: c.start,
        due: c.due,
        priority: c.priority,
        assignees: (c.assignee_ids as string[]).map((id) => ({ id, name: person.get(id)?.name ?? null, email: person.get(id)?.email ?? null })),
        client_visible: c.client_visible,
        created_at: c.created_at,
      })),
  });
}

export async function POST(req: Request) {
  const auth = await apiAuth(req);
  if (auth instanceof NextResponse) return auth;
  const parsed = Create.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid task", details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) }, { status: 400 });
  const x = parsed.data;

  const { data: board } = await auth.db.from("boards").select("id,client_id,name").eq("id", x.project).maybeSingle();
  if (!board) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const { data: cols } = await auth.db.from("lists").select("id,kind,position").eq("board_id", board.id).order("position");
  const column = x.column ? cols?.find((c) => c.id === x.column) : (cols?.find((c) => !c.kind) ?? cols?.[0]);
  if (!column) return NextResponse.json({ error: x.column ? "Column not found in this project" : "This project has no columns" }, { status: 400 });

  let assignees: string[] = [];
  if (x.assignee_emails?.length) {
    const { data: found } = await auth.db.from("profiles").select("id,email,role").in("email", x.assignee_emails.map((e) => e.toLowerCase()));
    assignees = (found ?? []).filter((p) => p.role === "admin" || p.role === "member").map((p) => p.id);
  }

  const now = new Date().toISOString();
  const { data: card, error } = await auth.db
    .from("cards")
    .insert({
      board_id: board.id,
      list_id: column.id,
      position: -1,
      title: x.title,
      description: x.description ?? "",
      due: x.due ?? null,
      priority: x.priority ?? "medium",
      assignee_ids: assignees,
      assigned_by: auth.createdBy,
      client_visible: x.client_visible ?? false,
      history: [{ at: now, userId: auth.createdBy, text: "created through the API" }],
    })
    .select("id")
    .single();
  if (error || !card) return NextResponse.json({ error: "Couldn't create the task." }, { status: 500 });

  if (assignees.length)
    await auth.db.from("notifications").insert(assignees.map((uid) => ({ user_id: uid, text: `New task from an integration: “${x.title}”`, href: `/boards/${board.id}?card=${card.id}`, kind: "assigned", created_by: auth.createdBy })));
  await auth.db.from("activity").insert({ user_id: auth.createdBy, text: `created “${x.title}” through the API`, board_id: board.id });

  return NextResponse.json({ id: card.id, project: board.id, column: column.id }, { status: 201 });
}
