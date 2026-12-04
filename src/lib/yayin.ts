/**
 * Site resmen açıldı mı? Vercel'de SITE_YAYINDA=evet yapılana kadar
 * arama motorları siteyi listelemez (robots.txt + noindex).
 */
export const yayinda = () => process.env.SITE_YAYINDA === "evet";
