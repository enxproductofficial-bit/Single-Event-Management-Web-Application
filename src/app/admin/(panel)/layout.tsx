import { Suspense } from "react";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/AdminShell";

async function AdminPanelFrame({ children }: { children: React.ReactNode }) {
  await connection();
  return <AdminShell>{children}</AdminShell>;
}

export default function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F3F6FA] text-sm font-medium text-slate-500">
          Loading Admin Console...
        </div>
      }
    >
      <AdminPanelFrame>{children}</AdminPanelFrame>
    </Suspense>
  );
}
