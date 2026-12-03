import { createClient } from "@supabase/supabase-js";
import { createScreenshotSignedUrls } from "@/lib/storage/server";

// A página pública fica em cache e pode ser servida velha por mais de uma hora.
// Por isso ela aponta para cá, e a URL assinada nasce no momento do pedido.
// O redirect fica 5 minutos no CDN, bem antes de a assinatura de 1 hora vencer.
const CACHE = "public, max-age=300, s-maxage=300";

interface PublicScreenshot {
  id: string;
  path: string;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return new Response(null, { status: 500 });

  const { slug, id } = await params;
  const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const result = await supabase.rpc("get_public_screenshots", { p_slug: slug });
  // Só imagem aprovada de projeto aprovado volta desta função.
  const screenshot = ((result.data ?? []) as PublicScreenshot[]).find((row) => row.id === id);
  if (result.error || !screenshot) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

  const signedUrl = (await createScreenshotSignedUrls([screenshot.path])).get(screenshot.path);
  if (!signedUrl) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(null, { status: 302, headers: { Location: signedUrl, "Cache-Control": CACHE } });
}
