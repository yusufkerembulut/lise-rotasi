import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import GirisFormu from "@/components/GirisFormu";

export const metadata: Metadata = {
  title: "Giriş yap",
  robots: { index: false, follow: false },
};

export default function GirisSayfasi() {
  return (
    <>
      <div className="band dh">
        <div className="wrap">
          <Link className="back" href="/">← Listeye dön</Link>
          <h1>Giriş yap</h1>
          <div className="loc">Okullara yorum yazmak ve yıldız vermek için.</div>
        </div>
      </div>
      <div className="band">
        <div className="wrap">
          <Suspense>
            <GirisFormu />
          </Suspense>
        </div>
      </div>
    </>
  );
}
