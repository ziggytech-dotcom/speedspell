import { supabase } from "@/lib/supabase";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await params;

  const { data, error } = await supabase
    .from("challenges")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !data) {
    return Response.json({ error: "Challenge not found" }, { status: 404 });
  }

  return Response.json(data);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await params;

  try {
    const body = await request.json();
    const { challenged_score, challenged_chain, challenged_device_id } = body;

    // Fetch current record to get challenger score
    const { data: existing, error: fetchError } = await supabase
      .from("challenges")
      .select("challenger_score, status")
      .eq("id", id)
      .single();

    if (fetchError || !existing) {
      return Response.json({ error: "Challenge not found" }, { status: 404 });
    }

    if (existing.status === "completed") {
      return Response.json({ error: "Challenge already completed" }, { status: 409 });
    }

    const challengerScore = existing.challenger_score ?? 0;
    const winner =
      challenged_score > challengerScore
        ? "challenged"
        : challenged_score < challengerScore
        ? "challenger"
        : "tie";

    const { data, error } = await supabase
      .from("challenges")
      .update({
        challenged_score,
        challenged_chain,
        challenged_device_id,
        status: "completed",
        winner,
        completed_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return Response.json({ error: error.message }, { status: 500 });
    }

    return Response.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return Response.json({ error: message }, { status: 500 });
  }
}
