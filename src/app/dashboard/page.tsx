import { Suspense } from "react";
import { connection } from "next/server";
import DashboardClient from "@/components/dashboard-client";

async function DynamicDashboard() {
  await connection();

  return <DashboardClient />;
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div role="status">Cargando panel...</div>}>
      <DynamicDashboard />
    </Suspense>
  );
}
