import client from "@/lib/anthropic";
import { SYSTEM_PROMPT, MODEL, MAX_TOKENS } from "@/lib/prompts";
import { createClient } from "@supabase/supabase-js";

function iteratorToStream(iterator: AsyncGenerator<Uint8Array>) {
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await iterator.next();
      if (done) {
        controller.close();
      } else {
        controller.enqueue(value);
      }
    },
  });
}

export async function POST(request: Request) {
  try {
    const { transcript } = await request.json();

    if (!transcript || typeof transcript !== "string" || transcript.trim().length === 0) {
      return Response.json({ error: "Transcript is required" }, { status: 400 });
    }

    const encoder = new TextEncoder();

    async function* generateStream() {
      let fullText = "";

      try {
        const response = await client.models.generateContentStream({
          model: MODEL,
          contents: `Please summarize the following meeting transcript:\n\n${transcript}`,
          config: {
            systemInstruction: SYSTEM_PROMPT,
            maxOutputTokens: MAX_TOKENS,
            thinkingConfig: { thinkingBudget: 5000 },
          },
        });

        for await (const chunk of response) {
          const text = chunk.text;
          if (text) {
            fullText += text;
            yield encoder.encode(
              `data: ${JSON.stringify({ type: "chunk", content: text })}\n\n`
            );
          }
        }

        yield encoder.encode(
          `data: ${JSON.stringify({ type: "done" })}\n\n`
        );

        // Save to Supabase (fire-and-forget)
        saveSummary(transcript, fullText).catch(() => {});
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "An error occurred";
        yield encoder.encode(
          `data: ${JSON.stringify({ type: "error", message })}\n\n`
        );
      }
    }

    const stream = iteratorToStream(generateStream());

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
}

async function saveSummary(transcript: string, summaryMarkdown: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey || supabaseUrl === "your-supabase-url-here") {
    return; // Supabase not configured, skip saving
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  // Extract title from first line of summary or use generic
  const titleMatch = summaryMarkdown.match(/## Summary\n+(.+)/);
  const title = titleMatch
    ? titleMatch[1].slice(0, 80)
    : `Meeting — ${new Date().toLocaleDateString()}`;

  // Extract action items as JSON
  const actionItems: { task: string; assignee: string; deadline: string }[] = [];
  const actionRegex = /- \[[ x]\] (.+?)(?:\s*—\s*\*\*Assignee\*\*:\s*(.+?))?(?:\s*—\s*\*\*Deadline\*\*:\s*(.+?))?$/gm;
  let match;
  while ((match = actionRegex.exec(summaryMarkdown)) !== null) {
    actionItems.push({
      task: match[1]?.trim() || "",
      assignee: match[2]?.trim() || "Unassigned",
      deadline: match[3]?.trim() || "TBD",
    });
  }

  await supabase.from("summaries").insert({
    title,
    transcript_preview: transcript.slice(0, 200),
    summary_markdown: summaryMarkdown,
    action_items: actionItems,
  });
}
