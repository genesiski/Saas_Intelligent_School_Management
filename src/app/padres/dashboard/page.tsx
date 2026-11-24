import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import ParentPortalDashboard from "./dashboard-client";
import { getParentPortalData } from "../portal-data";

export const metadata: Metadata = {
  title: "Estado de cuenta | Portal de Padres",
  robots: { index: false, follow: false },
};

async function DashboardContent() {
  await connection();
  const portalData = await getParentPortalData();
  if (!portalData) redirect("/padres");

  return (
    <ParentPortalDashboard
      student={portalData.student}
      payments={portalData.payments}
    />
  );
}

export default function ParentPortalDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-10" role="status">
          Cargando estado de cuenta...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
