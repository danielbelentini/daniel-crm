"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR">
      <body>
        <div className="flex min-h-screen flex-col items-center justify-center bg-slate-100 text-center">
          <h2 className="text-xl font-bold text-slate-800">Erro na aplicacao</h2>
          <p className="mt-1 max-w-md text-sm text-slate-500">{error.message}</p>
          <button
            onClick={reset}
            className="mt-5 rounded-xl bg-slate-900 px-5 py-2.5 font-medium text-white"
          >
            Recarregar
          </button>
        </div>
      </body>
    </html>
  );
}
