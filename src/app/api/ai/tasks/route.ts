import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

/**
 * AI quick-add: turns plain words ("Priya to send the logo options by Friday, urgent")
 * or pasted meeting notes into draft tasks. Nothing is saved here: the browser shows the
 * drafts for the person to edit and confirm, then creates them through the normal store.
 *
 * Needs ANTHROPIC_API_KEY on the server. Only signed-in team members (admin/member) can call it.
 */
export const maxDuration = 60;

const MAX_TEXT = 15_000;

const Draft = z.object({
  title: z.string().describe("Short task title, starts with a verb, under 80 characters"),
  description: z.string().describe("One or two sentences of useful context from the text, or empty"),
  listId: z.string().nullable().describe("id of the column to put it in, or null for the first working column"),
  assigneeIds: z.array(z.string()).describe("ids of people from the list given, only if the text names them"),
  due: z.string().nullable().describe("Due date as YYYY-MM-DD, only if the text gives or implies one"),
  priority: z.enum(["urgent", "high", "medium", "low"]),
  labelIds: z.array(z.string()).describe("ids of labels from the list given that clearly fit"),
  subtasks: z.array(z.string()).describe("Steps the text spells out inside this task; usually empty"),
});
const Result = z.object({
  tasks: z.array(Draft),
  note: z.string().describe("One short sentence for the person, e.g. what was unclear. Empty if nothing."),
});

const Input = z.object({
  text: z.string().min(1).max(MAX_TEXT),
  mode: z.enum(["quick", "notes"]),
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weekday: z.string().max(12),
  project: z.string().max(200),
  lists: z.array(z.object({ id: z.string(), name: z.string() })).max(40),
  people: z.array(z.object({ id: z.string(), name: z.string(), title: z.string().optional() })).max(200),
  labels: z.array(z.object({ id: z.string(), name: z.string() })).max(100),
});

const SYSTEM = `You turn what a team member types into draft tasks for a project board in Workboard, a task tool used by a small agency in India.

The person will review and edit your drafts before anything is saved, so be accurate rather than exhaustive:
- Only create tasks the text actually asks for. Never invent work.
- In meeting notes, pick out action items (who will do what, by when). Skip discussion, decisions and background unless they are needed as context in a description.
- Titles are short and start with a verb ("Send logo options to Rohit"). Keep names and specifics from the text.
- Assign people only when the text names them (first names or nicknames are fine). Use only ids from the people list. "Me"/"I" means nobody specific: leave it unassigned.
- Dates: work them out from today's date. "Friday" means the coming Friday; "next week" with no day means next Monday; "EOD" means today. Leave due as null when no date is given.
- Priority: urgent for "urgent", "asap", "today itself", "critical"; high for "important", "priority"; low for "whenever", "low priority"; otherwise medium.
- Columns: use a column only when the text clearly says where the work stands ("already in review", "done"); otherwise null.
- Use only ids from the lists given; never make up an id.
- If the text has no actionable work, return an empty task list and say why in the note.`;

async function staffOnly(): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null; // demo mode (no database): local use only
  const store = await cookies();
  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list: { name: string; value: string; options: CookieOptions }[]) => list.forEach(({ name, value, options }) => store.set(name, value, options)),
    },
  });
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return "Please sign in again.";
  const { data } = await sb.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (!data || !["admin", "member"].includes(data.role)) return "Only team members can use AI quick-add.";
  return null;
}

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "AI quick-add isn't switched on yet: an admin needs to add an ANTHROPIC_API_KEY to the server settings." }, { status: 503 });
  }
  const denied = await staffOnly();
  if (denied) return NextResponse.json({ error: denied }, { status: 401 });

  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: `Please keep it under ${MAX_TEXT.toLocaleString("en-IN")} characters.` }, { status: 400 });
  const x = parsed.data;

  const context = [
    `Today: ${x.weekday}, ${x.today}`,
    `Project: ${x.project}`,
    `Columns (id: name): ${x.lists.map((l) => `${l.id}: ${l.name}`).join("; ")}`,
    `People (id: name, role): ${x.people.map((p) => `${p.id}: ${p.name}${p.title ? `, ${p.title}` : ""}`).join("; ") || "none"}`,
    `Labels (id: name): ${x.labels.map((l) => `${l.id}: ${l.name}`).join("; ") || "none"}`,
  ].join("\n");
  const ask = x.mode === "notes" ? "Here are meeting notes. Pull out the action items as tasks." : "Turn this into one or more tasks.";

  const client = new Anthropic();
  try {
    const response = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      // quick lines need little thought; long notes get a bit more
      output_config: { effort: x.mode === "notes" ? "medium" : "low", format: betaZodOutputFormat(Result) },
      // if a safety check declines, the API retries on a fallback model in the same call
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [{ role: "user", content: `${context}\n\n${ask}\n\n<text>\n${x.text}\n</text>` }],
    });

    if (response.stop_reason === "refusal") {
      return NextResponse.json({ error: "The AI couldn't help with this text. Try rewording it or add the tasks by hand." }, { status: 422 });
    }
    const out = response.parsed_output;
    if (!out) return NextResponse.json({ error: "The AI reply couldn't be read. Please try again." }, { status: 502 });

    // Keep only ids we actually sent; anything else is dropped rather than trusted.
    const lists = new Set(x.lists.map((l) => l.id));
    const people = new Set(x.people.map((p) => p.id));
    const labels = new Set(x.labels.map((l) => l.id));
    const tasks = out.tasks.slice(0, 50).map((t) => ({
      title: t.title.trim().slice(0, 200),
      description: t.description.trim().slice(0, 4000),
      listId: t.listId && lists.has(t.listId) ? t.listId : null,
      assigneeIds: [...new Set(t.assigneeIds.filter((id) => people.has(id)))],
      due: t.due && /^\d{4}-\d{2}-\d{2}$/.test(t.due) ? t.due : null,
      priority: t.priority,
      labelIds: [...new Set(t.labelIds.filter((id) => labels.has(id)))],
      subtasks: t.subtasks.map((s) => s.trim().slice(0, 300)).filter(Boolean).slice(0, 20),
    })).filter((t) => t.title);

    return NextResponse.json({ tasks, note: out.note.trim() });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "The AI is busy right now. Try again in a minute." }, { status: 429 });
    if (e instanceof Anthropic.AuthenticationError) return NextResponse.json({ error: "The server's AI key isn't valid. An admin needs to update it." }, { status: 503 });
    if (e instanceof Anthropic.APIError) {
      console.error("[ai/tasks]", e.status, e.message);
      return NextResponse.json({ error: "The AI service had a problem. Please try again." }, { status: 502 });
    }
    console.error("[ai/tasks]", e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
