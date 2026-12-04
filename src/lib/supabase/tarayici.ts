"use client";
import { createBrowserClient } from "@supabase/ssr";
import { supabaseOrtam } from "./ortam";

/** Tarayıcı bileşenleri için Supabase istemcisi. */
export function tarayiciIstemcisi() {
  const ortam = supabaseOrtam();
  if (!ortam) throw new Error("Supabase ayarları eksik (.env.local)");
  return createBrowserClient(ortam.url, ortam.anahtar);
}
