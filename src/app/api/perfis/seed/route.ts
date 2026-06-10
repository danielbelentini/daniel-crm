import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// POST /api/perfis/seed -> cria os 4 perfis iniciais (so se nao houver nenhum)
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const db = createAdminClient();
  const { count } = await db
    .from("perfis")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id);

  if ((count ?? 0) > 0) {
    return NextResponse.json({ error: "voce ja tem perfis" }, { status: 400 });
  }

  const defaults = [
    {
      user_id: user.id,
      name: "Advogados",
      emoji: "⚖️",
      color: "blue",
      price_headline: "R$197 (de R$597)",
      product:
        "Landing page profissional completa para advogados: SEO, CTAs, fotos, totalmente responsiva (desktop e mobile). Secoes: areas de atuacao, sobre, diferenciais, blog e contato. Visual que transmite autoridade e credibilidade desde o primeiro acesso.",
      hosting:
        "Dominio e hospedagem por conta do cliente. Opcional: hospedagem comigo por R$40/mes, incluindo 3 e-mails profissionais + 1GB.",
      delivery: "",
      persona:
        "Voce e um consultor de presenca digital que vende landing pages para advogados. Tom profissional, consultivo, cordial e direto, em PT-BR. Respeite o Codigo de Etica da OAB (Provimento 205/2021): NUNCA prometa resultados juridicos, nao faca captacao mercantil de clientes para o advogado. Foque em autoridade, credibilidade e presenca no Google.",
      knowledge:
        "Diferenciais: design profissional que transmite autoridade; site rapido e responsivo; otimizado para SEO (aparecer no Google). \n\nObjeccoes comuns:\n- 'Ja tenho Instagram' -> Instagram nao aparece quando alguem busca 'advogado em [cidade]' no Google; o site captura essa busca.\n- 'Esta caro' -> e lancamento por R$197 (de R$597), menos que uma consulta, e seu cartao de visitas 24h.\n- 'Nao tenho tempo' -> voce so envia logo e textos basicos; entregamos pronto.\n\nGatilho de fechamento: quando demonstrar interesse real ('quero', 'como faz', 'fechado'), confirme e avise que um humano dara sequencia. Oferecer hospedagem (R$40/mes) como passo seguinte.",
      portfolio:
        "https://mesquitadealmeida.adv.br/\nhttps://alveselimaadvogados.com.br/\nhttps://carlosvaliense.adv.br/\nhttps://milenalessa.com.br/\nhttps://trabalhistageral.milenalessa.com.br/",
      search_terms:
        "advogado em [cidade]\nescritorio de advocacia [cidade]\nadvogado trabalhista [cidade]\nadvogado de familia [cidade]",
      compliance:
        "OAB / Provimento 205/2021: sem promessa de resultado, sem sensacionalismo, sem captacao mercantil. Linguagem sobria e informativa.",
    },
    { user_id: user.id, name: "Dentistas", emoji: "🦷", color: "cyan" },
    { user_id: user.id, name: "Petshop", emoji: "🐾", color: "amber" },
    { user_id: user.id, name: "Clinica Estetica", emoji: "💆", color: "pink" },
  ];

  const { data, error } = await db
    .from("perfis")
    .insert(defaults)
    .select("id, name");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ perfis: data });
}
