import LoginForm from "@/components/LoginForm";

// Dinamica: depende de runtime (Supabase) e nao deve ser pre-renderizada.
export const dynamic = "force-dynamic";

export default function LoginPage() {
  return <LoginForm />;
}
