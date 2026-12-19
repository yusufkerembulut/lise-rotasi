"use client";
import { createBrowserClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { supabaseOrtam } from "./ortam";

function ortamAl() {
  const ortam = supabaseOrtam();
  if (!ortam) throw new Error("Supabase ayarları eksik (.env.local)");
  return ortam;
}

/**
 * Tarayıcı bileşenleri için Supabase istemcisi (oturum çerezlerde).
 * Adresteki giriş bilgisini kendisi aramaz; giriş sayfası bunu girisBilgisiniAl ile yapar.
 */
export function tarayiciIstemcisi() {
  const ortam = ortamAl();
  return createBrowserClient(ortam.url, ortam.anahtar, { auth: { detectSessionInUrl: false } });
}

/**
 * Yalnızca giriş e-postası göndermek için. "implicit" akışta e-postadaki bağlantı oturumu
 * adresin # kısmında getirir; böylece e-posta başka bir tarayıcıda (ör. Gmail uygulamasının
 * içindeki tarayıcıda) açılsa da giriş olur. PKCE akışı yalnızca aynı tarayıcıda çalışır.
 */
export function epostaIstemcisi() {
  const ortam = ortamAl();
  return createClient(ortam.url, ortam.anahtar, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** E-postadaki bağlantıdan dönülünce adresteki (#access_token=…) oturumu alır ve adresi temizler. */
export async function girisBilgisiniAl(): Promise<"yok" | "tamam" | "hata"> {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.get("access_token") && !h.get("error")) return "yok";
  history.replaceState(history.state, "", location.pathname + location.search);
  const access_token = h.get("access_token"), refresh_token = h.get("refresh_token");
  if (!access_token || !refresh_token) return "hata";
  const { error } = await tarayiciIstemcisi().auth.setSession({ access_token, refresh_token });
  return error ? "hata" : "tamam";
}
