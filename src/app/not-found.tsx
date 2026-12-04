import Link from "next/link";

export default function Bulunamadi() {
  return (
    <main className="band">
      <div className="wrap">
        <h1>Aradığın sayfa bulunamadı</h1>
        <p>Okul kaldırılmış ya da link hatalı olabilir.</p>
        <Link className="btn" href="/">Okul listesine dön</Link>
      </div>
    </main>
  );
}
