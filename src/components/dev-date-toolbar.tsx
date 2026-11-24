"use client";

import {
  setSimulatedCurrentMonth,
  useCurrentMonthSnapshot,
} from "@/lib/institution-settings";
import { DEMO_ACCOUNT_EMAIL } from "@/lib/demo-account";
import { supabase } from "@/lib/supabase";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export default function DevDateToolbar() {
  const pathname = usePathname();
  const currentMonth = useCurrentMonthSnapshot();
  const [isDemoAccount, setIsDemoAccount] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development" || !supabase) return;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsDemoAccount(
        session?.user.email?.toLowerCase() === DEMO_ACCOUNT_EMAIL,
      );
    });

    return () => subscription.unsubscribe();
  }, []);

  if (
    process.env.NODE_ENV !== "development" ||
    pathname === "/" ||
    pathname === "/login" ||
    pathname.startsWith("/padres") ||
    !isDemoAccount
  ) {
    return null;
  }

  return (
    <aside
      aria-label="Herramientas de prueba"
      className="flex flex-wrap items-center justify-center gap-3 border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100"
    >
      <span className="font-semibold">Modo de prueba · Fecha simulada</span>
      <label className="flex items-center gap-2">
        <span>Mes y año</span>
        <input
          aria-label="Seleccionar mes y año simulados"
          className="rounded-md border border-amber-400 bg-white px-2 py-1 text-slate-900 dark:border-amber-700 dark:bg-slate-900 dark:text-white"
          type="month"
          value={currentMonth}
          onChange={(event) =>
            setSimulatedCurrentMonth(event.currentTarget.value || null)
          }
        />
      </label>
      <button
        className="rounded-md border border-amber-500 px-2.5 py-1 font-medium transition hover:bg-amber-100 dark:border-amber-700 dark:hover:bg-amber-900/60"
        type="button"
        onClick={() => setSimulatedCurrentMonth(null)}
      >
        Restablecer fecha real
      </button>
    </aside>
  );
}
