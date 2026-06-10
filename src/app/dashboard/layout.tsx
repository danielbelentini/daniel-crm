import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Sidebar from "@/components/Sidebar";
import ConfirmProvider from "@/components/ConfirmProvider";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  return (
    <ConfirmProvider>
      <div className="flex h-screen overflow-hidden">
        <Sidebar email={user.email ?? undefined} />
        <main className="app-bg flex-1 overflow-y-auto px-6 py-8 md:px-10">
          <div className="fade-up">{children}</div>
        </main>
      </div>
    </ConfirmProvider>
  );
}
