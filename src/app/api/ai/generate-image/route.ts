import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/supabase/server";
import { openAIGate, aiFailureResponse, type AIGate } from "@/lib/ai/ai-gate";
import { canBringOwnKeys } from "@/lib/ai-credit-config";
import { readImageRequest } from "@/lib/ai/image-generation";
import { drawImages, promptFromDesign } from "@/lib/ai/image-provider";
import { IMAGE_MODELS, imageCredits, type GeneratedImage, type ImageModel } from "@/lib/ai/image-models";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const ROUTE = "ai/generate-image";
/** Leaves time to store the images before the function itself is stopped. */
const DRAW_MS = 105_000;
const MAX_BODY_BYTES = 4_400_000;
const BUCKET = "canvas-uploads";

const platformKey = (provider: ImageModel["provider"]) =>
  provider === "google" ? process.env.GOOGLE_GENERATIVE_AI_API_KEY : process.env.OPENAI_API_KEY;

/** GET: the models this user can draw with, and which of them run on their own key. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: subscription } = await supabase.from("subscriptions").select("plan_id").eq("user_id", user.id).single();
  const canOwn = canBringOwnKeys(subscription?.plan_id || "free");
  const { data: keys } = canOwn
    ? await supabase.from("user_api_keys").select("provider").eq("user_id", user.id).eq("is_active", true)
    : { data: [] };
  const own = new Set((keys ?? []).map((k: { provider: string }) => k.provider));
  return NextResponse.json({
    models: IMAGE_MODELS.filter((m) => own.has(m.provider) || platformKey(m.provider)).map((m) => ({ id: m.id, ownKey: own.has(m.provider) })),
    canBringKeys: canOwn,
  });
}

export async function POST(request: Request) {
  let gate: AIGate | null = null;
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return NextResponse.json({ error: "The reference images are too large together. Remove one and try again." }, { status: 413 });
    let body: unknown = null;
    try { body = JSON.parse(raw); } catch { /* refused below */ }
    const wanted = readImageRequest(body);
    if (typeof wanted === "string") return NextResponse.json({ error: wanted }, { status: 400 });

    const { model, count } = wanted;
    const access = await openAIGate(supabase, user.id, { route: ROUTE, bucket: "images", cost: imageCredits(model, count), provider: model.provider });
    if (access instanceof NextResponse) return access;
    gate = access;
    const key = access.ownKey ?? platformKey(model.provider);
    if (!key) {
      await access.release();
      await access.refund();
      return NextResponse.json({ error: `${model.name} isn't set up here. Choose another model.` }, { status: 503 });
    }

    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(DRAW_MS)]);
    const prompt = await promptFromDesign(wanted, signal);
    const { images, usage } = await drawImages({ ...wanted, prompt }, key, signal);

    // Stored here rather than sent back: four images don't fit in a response.
    const stored = await Promise.all(images.map(async ({ bytes, mime, ext }) => {
      const path = `canvas-images/${Date.now()}-generated-${randomUUID()}.${ext}`;
      const { data, error } = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: mime, cacheControl: "31536000" });
      if (error || !data) {
        console.error(`[${ROUTE}] storing an image failed`, error);
        return null;
      }
      return { url: supabase.storage.from(BUCKET).getPublicUrl(data.path).data.publicUrl, bytes: bytes.length };
    }));
    const results = stored.filter((s): s is GeneratedImage => s !== null);
    if (results.length === 0) throw new Error("No generated image could be stored");

    const missing = count - results.length;
    if (missing > 0) await access.refund(imageCredits(model, missing));
    await access.release();
    // Real cost per image, to hold the credit prices against.
    console.info(`[${ROUTE}] ${JSON.stringify({ model: model.id, asked: count, made: results.length, references: wanted.references.length, ownKey: !!access.ownKey, usage })}`);
    return NextResponse.json({ images: results, prompt, missing, credits: access.ownKey ? 0 : imageCredits(model, results.length) });
  } catch (error) {
    if (request.signal.aborted) {
      // Cancelled by the user: nothing went wrong, and nothing is charged.
      await gate?.release();
      await gate?.refund();
      return NextResponse.json({ error: "Cancelled." }, { status: 499 });
    }
    return aiFailureResponse(error, gate, ROUTE, "The image could not be made. Try again in a moment.");
  }
}
