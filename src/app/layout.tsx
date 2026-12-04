import type { Metadata, Viewport } from "next";
// Yazı tipleri pakette; Google Fonts'a istek gitmez (KVKK açısından daha temiz).
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter-tight/600.css";
import "@fontsource/inter-tight/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "LGS Tercih Robotu", template: "%s · LGS Tercih Robotu" },
  description:
    "Liseleri il, ilçe, okul türü ve başarı yüzdesine göre filtrele; taban puanları, üniversite derecelerini ve yorumları gör, 10 tercihini listele.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#00463c",
};

export default function KokDuzen({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
