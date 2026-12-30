"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { auth } from "@/lib/firebase";
import { canAccessCrm } from "@/lib/crm-access";
import { CrmSidebar } from "@/components/crm/crm-sidebar";
import { LexiFloatingChat } from "@/components/crm/lexi/lexi-floating-chat";
import { CrmPipelineProvider } from "@/contexts/crm-pipeline-context";
import { CrmLeadsProvider } from "@/contexts/crm-leads-context";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, userProfile, loading, signOut } = useAuth();
  const router = useRouter();
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void auth.authStateReady().finally(() => {
      if (!cancelled) setAuthReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!authReady || loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (userProfile && !canAccessCrm(userProfile)) {
      signOut().then(() => router.replace("/login"));
    }
  }, [authReady, user, userProfile, loading, router, signOut]);

  if (!authReady || loading || !user || !userProfile || !canAccessCrm(userProfile)) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <CrmPipelineProvider>
      <CrmLeadsProvider>
        {/* Mobile: column (top bar + scroll). Desktop: row (sidebar + scroll). */}
        <div className="flex h-dvh min-h-0 w-full max-w-full flex-col overflow-hidden md:flex-row">
          <CrmSidebar />
          <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-background p-3 sm:p-4 md:p-6">
            <div className="mx-auto w-full min-w-0 max-w-full">{children}</div>
          </main>
          <LexiFloatingChat />
        </div>
      </CrmLeadsProvider>
    </CrmPipelineProvider>
  );
}
