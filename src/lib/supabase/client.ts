"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "./config";

export function createClient() {
  const config = getSupabaseConfig();
  if (!config) throw new Error("La connexion Supabase n’est pas configurée.");
  return createBrowserClient(config.url, config.key);
}
