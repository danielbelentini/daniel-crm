import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-100 text-center">
      <p className="text-5xl font-bold text-slate-300">404</p>
      <h2 className="mt-2 text-lg font-semibold text-slate-700">Pagina nao encontrada</h2>
      <Link
        href="/dashboard"
        className="mt-5 rounded-xl bg-emerald-500 px-5 py-2.5 font-medium text-white transition hover:bg-emerald-600"
      >
        Voltar ao inicio
      </Link>
    </div>
  );
}
