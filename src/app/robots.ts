import type { MetadataRoute } from "next";
import { yayinda } from "@/lib/yayin";

/** Site resmen açılana kadar arama motorlarına "listeleme" denir. */
export default function robots(): MetadataRoute.Robots {
  return yayinda()
    ? { rules: { userAgent: "*", allow: "/" } }
    : { rules: { userAgent: "*", disallow: "/" } };
}
