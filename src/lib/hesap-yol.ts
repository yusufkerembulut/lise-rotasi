/** Giriş sonrası dönülecek adres: yalnızca site içi yollar kabul edilir (açık yönlendirme olmasın). */
export function guvenliYol(yol: string | null | undefined): string {
  return yol && /^\/(?![/\\])/.test(yol) ? yol : "/";
}
