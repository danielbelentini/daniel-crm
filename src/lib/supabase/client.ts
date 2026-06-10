"use client";

import { createBrowserClient } from "@supabase/ssr";

// Cliente Supabase para uso no NAVEGADOR (componentes "use client").
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
