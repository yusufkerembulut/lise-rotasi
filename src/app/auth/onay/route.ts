/** E-postadaki giriş bağlantısı buraya döner: tek kullanımlık kodu oturuma çevirip geri yollar. */
import { NextResponse, type NextRequest } from "next/server";
import { guvenliYol } from "@/lib/hesap-yol";
import { sunucuIstemcisi } from "@/lib/supabase/sunucu";

export async function GET(istek: NextRequest) {
  const { searchParams, origin } = new URL(istek.url);
  const kod = searchParams.get("code");
  const sonra = guvenliYol(searchParams.get("sonra"));
  const db = await sunucuIstemcisi();
  if (kod && db) {
    const { error } = await db.auth.exchangeCodeForSession(kod);
    // Ad henüz seçilmediyse giriş sayfası sorar, sonra "sonra"ya döner.
    if (!error) return NextResponse.redirect(`${origin}/giris?sonra=${encodeURIComponent(sonra)}`);
  }
  return NextResponse.redirect(`${origin}/giris?hata=baglanti&sonra=${encodeURIComponent(sonra)}`);
}
