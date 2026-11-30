import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { NextResponse } from "next/server";
import { z } from "zod";
import { NO_KEY, staffOnly } from "@/lib/ai";

/**
 * AI risk check (admins): reads a summary of every active project and the team's workload,
 * and points out what is likely to slip and what to do about it. Read-only: it changes nothing.
 */
export const maxDuration = 60;

const Project = z.object({
  name: z.string().max(200),
  client: z.string().max(200),
  deadline: z.string().nullable(),
  status: z.string().max(20),
  open: z.number(),
  done: z.number(),
  overdue: z.number(),
  dueThisWeek: z.number(),
  unassigned: z.number(),
  waitingOnClient: z.number(),
  waitingDays: z.number().describe("Days the oldest item has waited for client approval"),
  hoursLogged: z.number(),
  budgetHours: z.number().nullable(),
});
const Person = z.object({ name: z.string().max(120), open: z.number(), overdue: z.number(), dueThisWeek: z.number(), hoursThisWeek: z.number() });
const Input = z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), projects: z.array(Project).max(200), people: z.array(Person).max(200) });

const Risk = z.object({
  level: z.enum(["high", "medium", "low"]),
  about: z.string().describe("The project or person this is about"),
  title: z.string().describe("Short headline, under 70 characters"),
  why: z.string().describe("One or two sentences citing the numbers that show the risk"),
  action: z.string().describe("One concrete next step for the admin"),
});
const Result = z.object({ summary: z.string().describe("Two sentences on the overall picture"), risks: z.array(Risk) });

const SYSTEM = `You are reviewing the work of a small agency for its founder, using a snapshot from their task tool.
Point out what is most likely to go wrong in the next two weeks: deadlines at risk, overloaded people, work stuck waiting on a client, unassigned work, projects over their hours budget.
- Base every point on the numbers given; never invent facts.
- Rank by impact: missed client deadlines and overloaded people come first.
- At most 8 risks. Skip anything healthy. If everything looks fine, say so and return few or no risks.
- Actions must be specific and doable today ("Move 3 of Priya's tasks to Kabir", "Chase Rohit for approval on the homepage").`;

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: NO_KEY }, { status: 503 });
  const denied = await staffOnly(true);
  if (denied) return NextResponse.json({ error: denied }, { status: 401 });
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Couldn't read the workspace summary." }, { status: 400 });

  const client = new Anthropic();
  try {
    const response = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "medium", format: betaZodOutputFormat(Result) },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [{ role: "user", content: `Today is ${parsed.data.today}.\n\n<snapshot>\n${JSON.stringify({ projects: parsed.data.projects, people: parsed.data.people })}\n</snapshot>` }],
    });
    if (response.stop_reason === "refusal") return NextResponse.json({ error: "The AI couldn't review this. Please try again later." }, { status: 422 });
    if (!response.parsed_output) return NextResponse.json({ error: "The AI reply couldn't be read. Please try again." }, { status: 502 });
    return NextResponse.json(response.parsed_output);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "The AI is busy right now. Try again in a minute." }, { status: 429 });
    if (e instanceof Anthropic.AuthenticationError) return NextResponse.json({ error: "The server's AI key isn't valid. An admin needs to update it." }, { status: 503 });
    if (e instanceof Anthropic.APIError) {
      console.error("[ai/risks]", e.status, e.message);
      return NextResponse.json({ error: "The AI service had a problem. Please try again." }, { status: 502 });
    }
    console.error("[ai/risks]", e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
