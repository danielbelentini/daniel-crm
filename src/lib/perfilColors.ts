// Mapa de cores dos perfis (carimbo). Token -> classes Tailwind.
// Como o Tailwind nao gera classes dinamicas, mantemos um mapa fixo.

export const PERFIL_COLORS: Record<string, { badge: string; dot: string; ring: string }> = {
  slate: { badge: "bg-slate-100 text-slate-700", dot: "bg-slate-400", ring: "ring-slate-200" },
  blue: { badge: "bg-blue-50 text-blue-700", dot: "bg-blue-500", ring: "ring-blue-200" },
  emerald: { badge: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500", ring: "ring-emerald-200" },
  cyan: { badge: "bg-cyan-50 text-cyan-700", dot: "bg-cyan-500", ring: "ring-cyan-200" },
  violet: { badge: "bg-violet-50 text-violet-700", dot: "bg-violet-500", ring: "ring-violet-200" },
  pink: { badge: "bg-pink-50 text-pink-700", dot: "bg-pink-500", ring: "ring-pink-200" },
  amber: { badge: "bg-amber-50 text-amber-700", dot: "bg-amber-500", ring: "ring-amber-200" },
  rose: { badge: "bg-rose-50 text-rose-700", dot: "bg-rose-500", ring: "ring-rose-200" },
  teal: { badge: "bg-teal-50 text-teal-700", dot: "bg-teal-500", ring: "ring-teal-200" },
  orange: { badge: "bg-orange-50 text-orange-700", dot: "bg-orange-500", ring: "ring-orange-200" },
};

export const COLOR_TOKENS = Object.keys(PERFIL_COLORS);

export function perfilColor(token?: string | null) {
  return PERFIL_COLORS[token || "slate"] ?? PERFIL_COLORS.slate;
}
