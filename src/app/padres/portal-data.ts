import "server-only";

import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

const SESSION_COOKIE = "educontrol-parent-session";

export type ParentPortalStudent = {
  id: string;
  full_name: string;
  grade_level: string | null;
  created_at: string | null;
  monthly_fee: number | string | null;
  discount_amount: number | string | null;
};

export type ParentPortalPayment = {
  id: string;
  amount: number | string | null;
  concept: string | null;
  payment_period: string | null;
  payment_type: string | null;
  remaining_balance: number | string | null;
  payment_method: string | null;
  created_at: string;
};

function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("El portal de padres no está configurado en el servidor.");
  }

  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function getParentPortalData() {
  const rawToken = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!rawToken) return null;

  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const admin = createAdminClient();
  const { data: session, error: sessionError } = await admin
    .from("parent_portal_sessions")
    .select("student_id")
    .eq("token_hash", tokenHash)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (sessionError) {
    throw new Error(`No se pudo validar la sesión del portal: ${sessionError.message}`);
  }
  if (!session) return null;

  const { data: student, error: studentError } = await admin
    .from("students")
    .select("id, full_name, grade_level, created_at, monthly_fee, discount_amount")
    .eq("id", session.student_id)
    .maybeSingle();
  if (studentError) {
    throw new Error(`No se pudo cargar el estudiante: ${studentError.message}`);
  }
  if (!student) return null;

  const payments: ParentPortalPayment[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await admin
      .from("payments")
      .select(
        "id, amount, concept, payment_period, payment_type, remaining_balance, payment_method, created_at",
      )
      .eq("student_id", student.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) {
      throw new Error(`No se pudo cargar el historial de pagos: ${error.message}`);
    }

    const page = (data ?? []) as ParentPortalPayment[];
    payments.push(...page);
    if (page.length < pageSize) break;
  }

  return {
    student: student as ParentPortalStudent,
    payments,
  };
}
