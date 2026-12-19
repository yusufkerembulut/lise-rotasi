"use client";
/** Sağ üstte küçük hesap düğmesi: "Giriş yap" ya da görünen ad. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useOturum } from "@/lib/hesap";

export default function HesapDugmesi() {
  const [o] = useOturum();
  const yol = usePathname();
  if (yol.startsWith("/giris") || o.durum === "yukleniyor") return null;
  const href = o.durum === "var" ? "/giris" : `/giris?sonra=${encodeURIComponent(yol)}`;
  return (
    <Link className="hesap" href={href}>
      {o.durum === "var" ? `👤 ${o.ad ?? "Hesabım"}` : "Giriş yap"}
    </Link>
  );
}
