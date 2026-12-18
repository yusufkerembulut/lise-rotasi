import type { Metadata } from "next";
import Karsilastirma from "@/components/Karsilastirma";
import { ilceMerkezleri } from "@/lib/veri";

export const revalidate = 600;
export const metadata: Metadata = { title: "Listemi karşılaştır" };

/** İşaretlenen okullar tarayıcıda saklandığı için okullar tarayıcıda yüklenir. */
export default async function KarsilastirSayfasi() {
  return <Karsilastirma ilceler={await ilceMerkezleri()} />;
}
