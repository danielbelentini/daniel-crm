import { createClient } from "@supabase/supabase-js";

// Cliente Supabase com SERVICE ROLE KEY — ignora RLS.
// USAR SOMENTE no servidor (rotas /api). Nunca importar em codigo de cliente.
// Sempre filtrar por user_id manualmente ao usar este cliente.
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    }
  );
}
