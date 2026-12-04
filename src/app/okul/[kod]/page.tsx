import Link from "next/link";
import { notFound } from "next/navigation";
import { genelIstemci } from "@/lib/supabase/genel";

// Geçici: okul sayfasının tamamı 3. adımda gelecek.
export default async function OkulSayfasi({ params }: { params: Promise<{ kod: string }> }) {
  const { kod } = await params;
  const db = genelIstemci();
  const { data } = db
    ? await db.from("okul_ozet").select("ad, il, ilce, tur").eq("kurum_kodu", decodeURIComponent(kod)).maybeSingle()
    : { data: null };
  if (!data) notFound();
  return (
    <div className="band dh">
      <div className="wrap">
        <Link className="back" href="/" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>← Listeye dön</Link>
        <h1>{data.ad}</h1>
        <div className="loc">{data.ilce}, {data.il} · {data.tur}</div>
        <p style={{ color: "var(--lime)" }}>Okulun ayrıntılı sayfası hazırlanıyor.</p>
      </div>
    </div>
  );
}
