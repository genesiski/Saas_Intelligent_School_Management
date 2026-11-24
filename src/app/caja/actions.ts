"use server";

import { createSupabaseServerClient } from "@/lib/supabase/server";

type RegisterCajaPaymentInput = {
  studentId: string;
  concept: "Pensión Mes Actual" | "Matrícula";
  paymentPeriod: string | null;
  amount: number;
  baseAmount: number;
  paymentMethod: "efectivo" | "transferencia";
  referenceMonth: string;
  paymentDate?: string;
};

type RegisterCajaPaymentResult = {
  payment_id: string | null;
  recorded_amount: number;
  applied_credit: number;
  credit_balance: number;
  remaining_balance: number;
  change_amount: number;
  guardian_phone: string;
};

function isRegisterCajaPaymentResult(
  value: unknown,
): value is RegisterCajaPaymentResult {
  if (!value || typeof value !== "object") return false;
  const payment = value as Record<string, unknown>;
  return (
    (typeof payment.payment_id === "string" ||
      payment.payment_id === null) &&
    typeof payment.recorded_amount === "number" &&
    Number.isFinite(payment.recorded_amount) &&
    typeof payment.applied_credit === "number" &&
    Number.isFinite(payment.applied_credit) &&
    typeof payment.credit_balance === "number" &&
    Number.isFinite(payment.credit_balance) &&
    typeof payment.remaining_balance === "number" &&
    Number.isFinite(payment.remaining_balance) &&
    typeof payment.change_amount === "number" &&
    Number.isFinite(payment.change_amount) &&
    typeof payment.guardian_phone === "string" &&
    payment.guardian_phone.trim() !== ""
  );
}

export async function registerCajaPayment(
  input: RegisterCajaPaymentInput,
): Promise<
  | { success: true; payment: RegisterCajaPaymentResult }
  | { success: false; error: string; committed?: boolean }
> {
  if (
    !input.studentId ||
    (input.concept !== "Pensión Mes Actual" && input.concept !== "Matrícula") ||
    !Number.isFinite(input.amount) ||
    input.amount < 0 ||
    !Number.isFinite(input.baseAmount) ||
    input.baseAmount < 0 ||
    (input.paymentMethod !== "efectivo" &&
      input.paymentMethod !== "transferencia") ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.referenceMonth) ||
    (input.paymentPeriod !== null &&
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.paymentPeriod)) ||
    (input.paymentDate !== undefined &&
      (!/^\d{4}-(0[1-9]|1[0-2])-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(
        input.paymentDate,
      ) ||
        !Number.isFinite(Date.parse(input.paymentDate)) ||
        input.paymentDate.slice(0, 7) !== input.referenceMonth))
  ) {
    return { success: false, error: "Los datos del pago no son válidos." };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) {
      return {
        success: false,
        error: `No se pudo validar la sesión: ${authError.message}`,
      };
    }

    if (!user) {
      return {
        success: false,
        error: "Debes iniciar sesión para registrar pagos.",
      };
    }

    const { data, error } = await supabase.rpc(
      "register_caja_payment_with_date",
      {
        p_student_id: input.studentId,
        p_concept: input.concept,
        p_period: input.paymentPeriod,
        p_amount: input.amount,
        p_base_amount: input.baseAmount,
        p_payment_method: input.paymentMethod,
        p_reference_month: input.referenceMonth,
        p_payment_date: input.paymentDate ?? null,
      },
    );

    if (error) {
      return { success: false, error: error.message };
    }

    if (!isRegisterCajaPaymentResult(data)) {
      return {
        success: false,
        error:
          "El pago pudo haberse registrado, pero no se pudo validar su resultado. Verifica los últimos pagos antes de reintentar.",
        committed: true,
      };
    }

    return {
      success: true,
      payment: data,
    };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "No se pudo completar el registro del pago.",
    };
  }
}
