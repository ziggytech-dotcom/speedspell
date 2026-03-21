import Stripe from "stripe";

export async function POST(): Promise<Response> {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    return Response.json({ error: "Stripe not configured" }, { status: 500 });
  }

  const stripe = new Stripe(secretKey);

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: { name: "SpeedSpell Premium" },
            unit_amount: 99, // $0.99
          },
          quantity: 1,
        },
      ],
      success_url: "https://speedspell.vercel.app?premium=success",
      cancel_url: "https://speedspell.vercel.app",
    });

    return Response.json({ url: session.url });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return Response.json({ error: message }, { status: 500 });
  }
}
