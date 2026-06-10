"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  LayoutDashboard,
  Smartphone,
  Search,
  MessageSquareText,
  KanbanSquare,
  Layers,
  Bot,
  LogOut,
  Zap,
  ShieldCheck,
} from "lucide-react";

const items = [
  { href: "/dashboard", label: "Visao geral", icon: LayoutDashboard },
  { href: "/dashboard/perfis", label: "Perfis", icon: Layers },
  { href: "/dashboard/instancias", label: "Instancias", icon: Smartphone },
  { href: "/dashboard/mensagens", label: "Mensagens", icon: MessageSquareText },
  { href: "/dashboard/leads", label: "Buscar leads", icon: Search },
  { href: "/dashboard/agente", label: "Agente IA", icon: Bot },
  { href: "/dashboard/crm", label: "CRM", icon: KanbanSquare },
  { href: "/dashboard/configuracoes", label: "Configuracoes", icon: ShieldCheck },
];

export default function Sidebar({ email }: { email?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();

  async function logout() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const initial = (email?.[0] ?? "u").toUpperCase();

  return (
    <aside className="relative flex w-64 shrink-0 flex-col border-r border-white/5 bg-gradient-to-b from-slate-900 to-slate-950 text-slate-300">
      {/* glow decorativo */}
      <div className="pointer-events-none absolute -left-10 top-10 h-40 w-40 rounded-full bg-emerald-500/10 blur-3xl" />

      {/* logo */}
      <div className="relative flex items-center gap-3 px-5 py-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-green-600 text-white shadow-glow ring-1 ring-white/20">
          <Zap className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-bold leading-tight text-white">Leads WhatsApp</p>
          <p className="text-[11px] text-slate-400">prospeccao inteligente</p>
        </div>
      </div>

      <div className="mx-5 mb-1 mt-2 h-px bg-white/5" />

      <nav className="relative mt-3 flex-1 space-y-1 px-3">
        <p className="px-3.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Menu
        </p>
        {items.map((item) => {
          const active =
            item.href === "/dashboard"
              ? pathname === item.href
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-white/10 text-white shadow-sm ring-1 ring-white/10"
                  : "text-slate-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              {active && (
                <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-emerald-400 to-green-500" />
              )}
              <Icon
                className={`h-4 w-4 transition ${
                  active ? "text-emerald-400" : "text-slate-500 group-hover:text-slate-300"
                }`}
              />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="relative m-3 rounded-2xl border border-white/10 bg-white/5 p-3">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-green-600 text-sm font-semibold text-white ring-2 ring-white/10">
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-slate-200">{email}</p>
            <p className="text-[10px] text-slate-500">conta ativa</p>
          </div>
        </div>
        <button
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-white/5 py-2 text-sm font-medium text-slate-300 transition hover:bg-rose-500/20 hover:text-rose-300"
        >
          <LogOut className="h-4 w-4" />
          Sair
        </button>
      </div>
    </aside>
  );
}
