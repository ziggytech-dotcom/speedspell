import { supabase } from "@/lib/supabase";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json();
    const { seed, starting_letter, challenger_score, challenger_chain, challenger_device_id } = body;

    if (!seed || !starting_letter) {
      return Response.json({ error: "seed and starting_letter are required" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("challenges")
      .insert({
        seed,
        starting_letter,
        challenger_score,
        challenger_chain,
        challenger_device_id,
      })
      .select("id")
      .single();

    if (error) {
      return Response.json({ error: error.message }, { status: 500 });
    }

    return Response.json({ challenge_id: data.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return Response.json({ error: message }, { status: 500 });
  }
}
