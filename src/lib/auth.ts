import { createClient } from "@/lib/supabase/server";

/**
 * Recupera o usuario logado a partir dos cookies da requisicao.
 * Retorna null se nao houver sessao valida.
 */
export async function getCurrentUser() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
