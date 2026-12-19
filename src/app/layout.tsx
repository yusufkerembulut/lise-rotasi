import type { Metadata, Viewport } from "next";
// Yazı tipleri pakette; Google Fonts'a istek gitmez (KVKK açısından daha temiz).
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter-tight/600.css";
import "@fontsource/inter-tight/700.css";
import "./globals.css";
import "./tasarim.css";
import HesapDugmesi from "@/components/HesapDugmesi";
import { GIRIS_BETIGI } from "@/lib/giris";
import { yayinda } from "@/lib/yayin";

export const metadata: Metadata = {
  title: { default: "LGS Tercih Robotu", template: "%s · LGS Tercih Robotu" },
  description:
    "Liseleri il, ilçe, okul türü ve başarı yüzdesine göre filtrele; taban puanları, üniversite derecelerini ve yorumları gör, 10 tercihini listele.",
  robots: yayinda() ? undefined : { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#00463c",
};

export default function KokDuzen({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: GIRIS_BETIGI }} />
      </head>
      <body>
        <HesapDugmesi />
        {children}
      </body>
    </html>
  );
}
