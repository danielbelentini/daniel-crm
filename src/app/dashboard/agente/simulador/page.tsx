import Link from "next/link";
import { ArrowLeft, FlaskConical } from "lucide-react";
import AgentSimulator from "@/components/AgentSimulator";
import TestarNumero from "@/components/TestarNumero";

export default function SimuladorPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href="/dashboard/agente"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-emerald-600"
      >
        <ArrowLeft className="h-4 w-4" /> Voltar para o Agente
      </Link>

      <h1 className="page-title flex items-center gap-2">
        <FlaskConical className="h-6 w-6 text-violet-600" /> Simulador do agente
      </h1>
      <p className="page-subtitle mb-7">
        Converse com o agente como se fosse o lead e afine os prompts. Nada aqui e enviado no
        WhatsApp.
      </p>

      <div className="mb-6">
        <TestarNumero />
      </div>

      <p className="mb-2 text-sm font-semibold text-slate-700">Ou simule aqui (sem WhatsApp)</p>
      <AgentSimulator />
    </div>
  );
}
