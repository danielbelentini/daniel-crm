import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  Smartphone,
  Search,
  CheckCircle2,
  Send,
  ArrowRight,
  TrendingUp,
  DollarSign,
  Sparkles,
} from "lucide-react";

export const dynamic = "force-dynamic";

const STAGES = [
  { key: "contato_iniciado", label: "Contato Iniciado", bar: "from-slate-400 to-slate-500" },
  { key: "respondeu", label: "Respondeu", bar: "from-sky-400 to-sky-500" },
  { key: "negociacao", label: "Negociacao", bar: "from-violet-400 to-violet-500" },
  { key: "briefing", label: "Briefing", bar: "from-amber-400 to-amber-500" },
  { key: "entregue", label: "Entregue", bar: "from-emerald-400 to-green-500" },
  { key: "followup", label: "FollowUp", bar: "from-cyan-400 to-cyan-500" },
  { key: "perdido", label: "Perdido", bar: "from-rose-400 to-red-500" },
];

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default async function DashboardPage() {
  const supabase = createClient();

  const [
    { count: instances },
    { count: leads },
    { count: comSite },
    { count: semSite },
    { count: enviados },
    { data: crmLeads },
  ] = await Promise.all([
    supabase.from("instances").select("*", { count: "exact", head: true }),
    supabase.from("leads").select("*", { count: "exact", head: true }),
    supabase.from("leads").select("*", { count: "exact", head: true }).eq("status", "pronto_com_site"),
    supabase.from("leads").select("*", { count: "exact", head: true }).eq("status", "pronto_sem_site"),
    supabase.from("leads").select("*", { count: "exact", head: true }).eq("status", "mensagem_enviada"),
    supabase.from("leads").select("crm_stage, deal_value").eq("status", "mensagem_enviada"),
  ]);

  // agrega funil
  const rows = crmLeads ?? [];
  const byStage = STAGES.map((s) => {
    const items = rows.filter((r) => (r.crm_stage ?? "contato_iniciado") === s.key);
    return {
      ...s,
      count: items.length,
      value: items.reduce((acc, r) => acc + (Number(r.deal_value) || 0), 0),
    };
  });
  const maxCount = Math.max(1, ...byStage.map((s) => s.count));

  const totalValue = rows.reduce((acc, r) => acc + (Number(r.deal_value) || 0), 0);
  const negociacaoValue = byStage
    .filter((s) => ["negociacao", "briefing"].includes(s.key))
    .reduce((acc, s) => acc + s.value, 0);
  const ganhoValue = byStage.find((s) => s.key === "entregue")?.value ?? 0;
  const wonCount = byStage.find((s) => s.key === "entregue")?.count ?? 0;
  const conversion = rows.length > 0 ? (wonCount / rows.length) * 100 : 0;

  const cards = [
    { label: "Instancias", value: instances ?? 0, icon: Smartphone, grad: "from-blue-500 to-indigo-500" },
    { label: "Leads capturados", value: leads ?? 0, icon: Search, grad: "from-violet-500 to-purple-500" },
    { label: "Prontos p/ envio", value: (comSite ?? 0) + (semSite ?? 0), icon: CheckCircle2, grad: "from-emerald-500 to-green-600" },
    { label: "Mensagens enviadas", value: enviados ?? 0, icon: Send, grad: "from-amber-500 to-orange-500" },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      {/* hero */}
      <div className="relative mb-7 overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-green-600 to-teal-700 p-7 text-white shadow-glow sm:p-9">
        {/* textura e glows */}
        <div className="pointer-events-none absolute inset-0 bg-grid-slate [background-size:22px_22px] opacity-40" />
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-emerald-300/20 blur-3xl" />

        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-sm ring-1 ring-white/20">
              <Sparkles className="h-3.5 w-3.5" /> Painel de prospeccao
            </span>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Visao geral</h1>
            <p className="mt-1 max-w-md text-sm text-white/80">
              Acompanhe seus leads, instancias e o funil de vendas em tempo real.
            </p>
          </div>

          {/* mini-stats no hero */}
          <div className="flex gap-3">
            <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-sm ring-1 ring-white/15">
              <p className="text-2xl font-bold leading-none">{leads ?? 0}</p>
              <p className="mt-1 text-[11px] text-white/70">Leads</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-sm ring-1 ring-white/15">
              <p className="text-2xl font-bold leading-none">{enviados ?? 0}</p>
              <p className="mt-1 text-[11px] text-white/70">Enviadas</p>
            </div>
            <Link
              href="/dashboard/leads"
              className="flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-emerald-700 shadow-lg transition hover:scale-[1.03]"
            >
              <Search className="h-4 w-4" /> Buscar
            </Link>
          </div>
        </div>
      </div>

      {/* metric cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="card card-hover group p-5">
              <div className="flex items-start justify-between">
                <div className={`mb-4 inline-flex rounded-xl bg-gradient-to-br ${c.grad} p-2.5 text-white shadow-lg transition group-hover:scale-105`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p className="text-3xl font-bold tracking-tight">{c.value}</p>
              <p className="text-sm text-slate-500">{c.label}</p>
            </div>
          );
        })}
      </div>

      {/* valores do funil */}
      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-2xl bg-gradient-to-br from-slate-800 to-slate-950 p-5 text-white shadow-lg">
          <div className="mb-2 inline-flex rounded-xl bg-white/10 p-2">
            <DollarSign className="h-5 w-5" />
          </div>
          <p className="text-2xl font-bold tracking-tight">{brl(totalValue)}</p>
          <p className="text-sm text-white/70">Valor total no funil</p>
          <div className="mt-3 flex gap-4 text-xs text-white/60">
            <span>Em negociacao: <b className="text-white/90">{brl(negociacaoValue)}</b></span>
          </div>
        </div>

        <div className="card flex flex-col justify-center p-5">
          <div className="mb-2 inline-flex w-fit rounded-xl bg-emerald-50 p-2 text-emerald-600">
            <DollarSign className="h-5 w-5" />
          </div>
          <p className="text-2xl font-bold tracking-tight text-slate-800">{brl(ganhoValue)}</p>
          <p className="text-sm text-slate-500">Fechado (Entregue) · {wonCount} ganhos</p>
        </div>

        <div className="card flex flex-col justify-center p-5">
          <div className="mb-2 inline-flex w-fit rounded-xl bg-violet-50 p-2 text-violet-600">
            <TrendingUp className="h-5 w-5" />
          </div>
          <p className="text-2xl font-bold tracking-tight text-slate-800">{conversion.toFixed(1)}%</p>
          <p className="mb-2 text-sm text-slate-500">Taxa de conversao</p>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-green-600"
              style={{ width: `${Math.min(conversion, 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* funil */}
      <div className="mt-6 card p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-semibold text-slate-800">Funil de vendas</h2>
          <Link href="/dashboard/crm" className="flex items-center gap-1 text-sm font-medium text-emerald-600 hover:underline">
            Abrir CRM <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            Nenhum lead no funil ainda. Envie mensagens na tela de Leads.
          </p>
        ) : (
          <div className="space-y-3">
            {byStage.map((s) => (
              <div key={s.key} className="flex items-center gap-3">
                <span className="w-32 shrink-0 text-sm text-slate-600">{s.label}</span>
                <div className="flex-1">
                  <div className="h-7 w-full overflow-hidden rounded-lg bg-slate-100">
                    <div
                      className={`flex h-full items-center justify-end rounded-lg bg-gradient-to-r ${s.bar} px-2 transition-all`}
                      style={{ width: `${Math.max((s.count / maxCount) * 100, s.count > 0 ? 8 : 0)}%` }}
                    >
                      {s.count > 0 && (
                        <span className="text-xs font-semibold text-white">{s.count}</span>
                      )}
                    </div>
                  </div>
                </div>
                <span className="w-28 shrink-0 text-right text-xs font-medium text-slate-500">
                  {s.value > 0 ? brl(s.value) : "—"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* atalhos */}
      <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Link href="/dashboard/instancias" className="card card-hover group flex items-center justify-between p-5">
          <div>
            <p className="font-semibold">Instancias</p>
            <p className="text-sm text-slate-500">Conectar WhatsApp</p>
          </div>
          <ArrowRight className="h-5 w-5 text-slate-400 transition group-hover:translate-x-1 group-hover:text-emerald-600" />
        </Link>
        <Link href="/dashboard/mensagens" className="card card-hover group flex items-center justify-between p-5">
          <div>
            <p className="font-semibold">Mensagens</p>
            <p className="text-sm text-slate-500">Criar modelos</p>
          </div>
          <ArrowRight className="h-5 w-5 text-slate-400 transition group-hover:translate-x-1 group-hover:text-emerald-600" />
        </Link>
        <Link href="/dashboard/leads" className="group flex items-center justify-between rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 p-5 text-white shadow-glow transition hover:-translate-y-0.5 hover:brightness-110">
          <div>
            <p className="font-semibold">Buscar leads</p>
            <p className="text-sm text-white/80">Google + WhatsApp</p>
          </div>
          <ArrowRight className="h-5 w-5 transition group-hover:translate-x-1" />
        </Link>
      </div>
    </div>
  );
}
