"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  getAcademicYearPeriods,
  getSchoolLevel,
  useCurrentMonthSnapshot,
  useInstitutionSettings,
} from "@/lib/institution-settings";
import { getActiveSchoolId } from "@/lib/school-context";
import {
  getAppliedPaymentCredit,
  getPaymentCreditBalance,
} from "@/lib/payment-credit-balance";

type PaymentMethod = "efectivo" | "transferencia";

type PaymentAlert = {
  id: string;
  studentId: string;
  phone: string | null;
  amount: number | string | null;
  concept: string | null;
  payment_period: string | null;
  payment_type: "Atrasado" | "Mes Actual" | "Adelanto" | null;
  remaining_balance: number | string | null;
  payment_method: PaymentMethod | string | null;
  displayCreatedAt: string | null;
  studentName: string;
  status: "Abonado" | "Pendiente total";
};

type Summary = {
  studentCount: number;
  monthlyRevenue: number;
  cashRevenue: number;
  transferRevenue: number;
  expectedRevenue: number;
  pendingBalance: number;
};

type StudentRecord = {
  id: string;
  full_name: string;
  guardian_phone: string | null;
  created_at: string | null;
  grade_level: string | null;
  monthly_fee: number | string | null;
  discount_amount: number | string | null;
};

type PeriodPayment = {
  id: string;
  student_id: string;
  amount: number | string | null;
  concept: string | null;
  payment_period: string | null;
  payment_type: "Atrasado" | "Mes Actual" | "Adelanto" | null;
  remaining_balance: number | string | null;
  payment_method: PaymentMethod | string | null;
  created_at: string;
};

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatCurrency(value: number) {
  return currency.format(value);
}

function getPendingBalance(concept: string | null) {
  const match = concept?.match(
    /saldo pendiente:\s*\$?\s*([\d,]+(?:\.\d{1,2})?)/i,
  );

  if (!match) return null;

  const amount = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(amount) ? amount : null;
}

async function loadAllPayments(
  schoolId: string,
): Promise<PeriodPayment[]> {
  if (!supabase) return [];

  const pageSize = 1000;
  const payments: PeriodPayment[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("payments")
      .select(
        "id, student_id, amount, concept, payment_period, payment_type, remaining_balance, payment_method, created_at",
      )
      .eq("school_id", schoolId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw new Error(`No se pudieron consultar los pagos: ${error.message}`);
    }

    const page = (data ?? []) as PeriodPayment[];
    payments.push(...page);
    if (page.length < pageSize) return payments;
  }
}

function formatPaymentDate(value: string) {
  return new Intl.DateTimeFormat("es-EC", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function getMonthRange(currentMonth: string) {
  const [year, month] = currentMonth.split("-").map(Number);
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 1);

  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
}

function getMonthLabel(month: string) {
  const [year, value] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("es-EC", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, value - 1, 1));
}

function getPreviousPensionPeriod(
  month: string,
  academicYear: string,
  activeMonths: number[],
) {
  const periods = getAcademicYearPeriods(academicYear).filter((period) =>
    activeMonths.includes(period.month),
  );
  const previous = periods.filter((period) => period.value < month).at(-1);
  if (previous) return previous.value;

  const [year, value] = month.split("-").map(Number);
  const date = new Date(year, value - 2, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getStudentMonthlyFee(
  student: StudentRecord,
  pensionFees: ReturnType<typeof useInstitutionSettings>["pensionFees"],
) {
  const level = getSchoolLevel(student.grade_level);
  const configuredFee = level ? pensionFees[level] : null;
  const monthlyFee = Number(configuredFee ?? student.monthly_fee ?? 0);
  const discount = Number(student.discount_amount ?? 0);
  if (!Number.isFinite(monthlyFee) || !Number.isFinite(discount)) {
    throw new Error(`La tarifa de ${student.full_name} no es válida.`);
  }
  return Math.max(0, Math.round((monthlyFee - discount) * 100) / 100);
}

function Icon({
  name,
  className = "h-5 w-5",
}: {
  name:
    | "students"
    | "revenue"
    | "transfer"
    | "alert"
    | "refresh"
    | "pending";
  className?: string;
}) {
  const common = {
    "aria-hidden": true as const,
    className,
    fill: "none",
    stroke: "currentColor",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    strokeWidth: 1.8,
    viewBox: "0 0 24 24",
  };

  switch (name) {
    case "students":
      return (
        <svg {...common}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="10" cy="7" r="4" />
          <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "revenue":
      return (
        <svg {...common}>
          <path d="M12 2v20m5-15H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
      );
    case "transfer":
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 10h18m-14 5h4" />
        </svg>
      );
    case "pending":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "alert":
      return (
        <svg {...common}>
          <path d="M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" />
          <path d="M12 9v4m0 3h.01" />
        </svg>
      );
    case "refresh":
      return (
        <svg {...common}>
          <path d="M20 7v5h-5M4 17v-5h5" />
          <path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2" />
        </svg>
      );
  }
}

export default function DashboardClient() {
  const currentMonth = useCurrentMonthSnapshot();
  const institutionSettings = useInstitutionSettings();
  const [monthSelection, setMonthSelection] = useState(() => ({
    currentMonth,
    selectedMonth: currentMonth,
  }));
  if (monthSelection.currentMonth !== currentMonth) {
    setMonthSelection({ currentMonth, selectedMonth: currentMonth });
  }
  const selectedMonth = monthSelection.selectedMonth;
  const [summary, setSummary] = useState<Summary>({
    studentCount: 0,
    monthlyRevenue: 0,
    cashRevenue: 0,
    transferRevenue: 0,
    expectedRevenue: 0,
    pendingBalance: 0,
  });
  const [alerts, setAlerts] = useState<PaymentAlert[]>([]);
  const [isLoading, setIsLoading] = useState(Boolean(supabase));
  const [isNotifying, setIsNotifying] = useState(false);
  const [notificationProgress, setNotificationProgress] = useState("");
  const [notificationMessage, setNotificationMessage] = useState("");
  const [notificationHasErrors, setNotificationHasErrors] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [errorMessage, setErrorMessage] = useState(
    supabase
      ? ""
      : "Configura NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY para conectar Supabase.",
  );
  const [connectionError, setConnectionError] = useState("");
  const requestId = useRef(0);

  const loadDashboard = useCallback(async () => {
    if (!supabase || !currentMonth || !selectedMonth) return;
    const currentRequest = ++requestId.current;
    setIsLoading(true);

    const { start, end } = getMonthRange(selectedMonth);
    const previousPeriod = getPreviousPensionPeriod(
      selectedMonth,
      institutionSettings.academicYear,
      institutionSettings.activePensionMonths,
    );
    const periodsToLoad = [...new Set([previousPeriod, selectedMonth])];

    try {
      const schoolId = await getActiveSchoolId();
      const [
        studentsResult,
        allPayments,
      ] = await Promise.all([
          supabase
            .from("students")
            .select(
              "id, full_name, guardian_phone, created_at, grade_level, monthly_fee, discount_amount",
            )
            .eq("school_id", schoolId),
          loadAllPayments(schoolId),
        ]);

      if (studentsResult.error) {
        throw new Error(
          `No se pudo cargar la matrícula: ${studentsResult.error.message}`,
        );
      }

      if (requestId.current !== currentRequest) return;

      let cashCents = 0;
      let transferCents = 0;

      for (const payment of allPayments) {
        if (payment.created_at < start || payment.created_at >= end) continue;
        const amount = Number(payment.amount);
        if (
          payment.amount === null ||
          payment.amount === "" ||
          !Number.isFinite(amount)
        ) {
          throw new Error("Se encontró un monto de pago mensual no válido.");
        }

        const receivedAmount = amount - getAppliedPaymentCredit(payment.concept);
        if (receivedAmount < 0) {
          throw new Error("Se encontró un pago con saldo aplicado mayor al monto.");
        }
        const amountCents = Math.round(
          (receivedAmount + Number.EPSILON) * 100,
        );
        switch (payment.payment_method?.trim().toLowerCase()) {
          case "efectivo":
            cashCents += amountCents;
            break;
          case "transferencia":
            transferCents += amountCents;
            break;
          default:
            throw new Error(
              `Método de pago mensual no reconocido: ${payment.payment_method ?? "vacío"}.`,
            );
        }
      }

      const cashRevenue = cashCents / 100;
      const transferRevenue = transferCents / 100;
      const students = (studentsResult.data ?? []) as StudentRecord[];
      const periodPayments = allPayments.filter(
        (payment) =>
          payment.payment_period !== null &&
          periodsToLoad.includes(payment.payment_period),
      );
      const latestPayments = new Map<string, PeriodPayment>();
      const creditBalances = new Map<string, number>();

      for (const payment of periodPayments) {
        if (!payment.payment_period) continue;
        latestPayments.set(
          `${payment.student_id}:${payment.payment_period}`,
          payment,
        );
      }

      const creditPaymentsByStudent = new Map<string, PeriodPayment[]>();
      for (const payment of allPayments) {
        if (payment.created_at >= end) continue;
        const studentPayments =
          creditPaymentsByStudent.get(payment.student_id) ?? [];
        studentPayments.push(payment);
        creditPaymentsByStudent.set(payment.student_id, studentPayments);
      }
      for (const [studentId, payments] of creditPaymentsByStudent) {
        creditBalances.set(studentId, getPaymentCreditBalance(payments));
      }

      const selectedMonthNumber = Number(selectedMonth.slice(5, 7));
      const isActivePensionMonth =
        institutionSettings.activePensionMonths.includes(selectedMonthNumber);
      let expectedCents = 0;
      let pendingCents = 0;
      const nextAlerts: PaymentAlert[] = [];

      if (isActivePensionMonth) {
        for (const student of students) {
          if (
            student.created_at &&
            student.created_at.slice(0, 7) > selectedMonth
          ) {
            continue;
          }

          const monthlyFee = getStudentMonthlyFee(
            student,
            institutionSettings.pensionFees,
          );
          const expectedForStudent = Math.round(monthlyFee * 100);
          expectedCents += expectedForStudent;

          const currentPayment = latestPayments.get(
            `${student.id}:${selectedMonth}`,
          );
          const previousPayment = latestPayments.get(
            `${student.id}:${previousPeriod}`,
          );
          const previousBalance =
            previousPayment?.remaining_balance === null ||
            previousPayment?.remaining_balance === undefined
              ? (getPendingBalance(previousPayment?.concept ?? null) ?? 0)
              : Number(previousPayment.remaining_balance);
          if (!Number.isFinite(previousBalance)) {
            throw new Error(
              `El saldo anterior de ${student.full_name} no es válido.`,
            );
          }
          const previousCredit =
            !currentPayment
              ? Math.max(0, -previousBalance)
              : 0;
          const storedBalance =
            currentPayment?.remaining_balance === null ||
            currentPayment?.remaining_balance === undefined
              ? getPendingBalance(currentPayment?.concept ?? null)
              : Number(currentPayment.remaining_balance);
          const openingBalance = Math.max(
            0,
            monthlyFee -
              (creditBalances.get(student.id) ??
                Math.round(previousCredit * 100)) /
                100,
          );
          if (
            currentPayment &&
            storedBalance !== null &&
            !Number.isFinite(storedBalance)
          ) {
            throw new Error(
              `El saldo del período de ${student.full_name} no es válido.`,
            );
          }
          const studentPending = currentPayment
            ? Math.max(
                0,
                storedBalance ?? 0,
              )
            : openingBalance;
          const studentPendingCents = Math.round(studentPending * 100);
          pendingCents += studentPendingCents;

          if (studentPendingCents > 0) {
            nextAlerts.push({
              id: currentPayment?.id ?? `${student.id}-${selectedMonth}`,
              studentId: student.id,
              phone: student.guardian_phone,
              amount: currentPayment?.amount ?? 0,
              concept: currentPayment?.concept ?? `Pensión — ${getMonthLabel(selectedMonth)}`,
              payment_period: selectedMonth,
              payment_type: currentPayment?.payment_type ?? "Mes Actual",
              remaining_balance: studentPending,
              payment_method: currentPayment?.payment_method ?? null,
              displayCreatedAt: currentPayment
                ? formatPaymentDate(currentPayment.created_at)
                : null,
              studentName: student.full_name?.trim() || "Estudiante",
              status: currentPayment ? "Abonado" : "Pendiente total",
            });
          }
        }
      }

      setSummary({
        studentCount: students.length,
        monthlyRevenue: (cashCents + transferCents) / 100,
        cashRevenue,
        transferRevenue,
        expectedRevenue: expectedCents / 100,
        pendingBalance: pendingCents / 100,
      });
      nextAlerts.sort(
        (left, right) =>
          Number(right.remaining_balance) - Number(left.remaining_balance) ||
          left.studentName.localeCompare(right.studentName, "es"),
      );
      setAlerts(nextAlerts);
      setErrorMessage("");
    } catch (error) {
      if (requestId.current === currentRequest) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "No se pudo cargar la información del dashboard.",
        );
      }
    } finally {
      if (requestId.current === currentRequest) {
        setIsLoading(false);
      }
    }
  }, [currentMonth, institutionSettings, selectedMonth]);

  const monthLabel = selectedMonth ? getMonthLabel(selectedMonth) : "";

  useEffect(() => {
    const client = supabase;
    if (!client || !currentMonth || !selectedMonth) return;
    const activeClient: NonNullable<typeof supabase> = client;

    let active = true;
    let channel: ReturnType<typeof activeClient.channel> | null = null;
    const initialLoad = window.setTimeout(() => void loadDashboard(), 0);

    async function subscribeToUpdates() {
      try {
        const schoolId = await getActiveSchoolId();
        if (!active) return;

        channel = activeClient
          .channel("dashboard-updates")
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "students",
              filter: `school_id=eq.${schoolId}`,
            },
            () => void loadDashboard(),
          )
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "payments",
              filter: `school_id=eq.${schoolId}`,
            },
            () => void loadDashboard(),
          )
          .subscribe((status) => {
            if (status === "SUBSCRIBED") {
              setIsConnected(true);
              setConnectionError("");
              void loadDashboard();
            } else {
              setIsConnected(false);
              if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                setConnectionError(
                  "No se pudo establecer la actualización en tiempo real.",
                );
              }
            }
          });
      } catch (error) {
        if (active) {
          setConnectionError(
            error instanceof Error
              ? error.message
              : "No se pudo validar el colegio del usuario.",
          );
          setIsConnected(false);
        }
      }
    }

    void subscribeToUpdates();

    return () => {
      active = false;
      window.clearTimeout(initialLoad);
      if (channel) void activeClient.removeChannel(channel);
    };
  }, [currentMonth, selectedMonth, loadDashboard]);

  async function notifyOverdueBalances() {
    const recipients = alerts.filter((alert) => alert.phone?.trim());
    if (recipients.length === 0) {
      setNotificationHasErrors(true);
      setNotificationMessage(
        "No hay representantes con celular registrado para notificar.",
      );
      return;
    }

    if (
      !window.confirm(
        `Se enviará un recordatorio por WhatsApp a ${recipients.length} representante(s) con saldo pendiente. ¿Deseas continuar?`,
      )
    ) {
      return;
    }

    setIsNotifying(true);
    setNotificationMessage("");
    setNotificationHasErrors(false);
    let sent = 0;
    const failures: string[] = [];

    for (const [index, alert] of recipients.entries()) {
      setNotificationProgress(
        `Enviando ${index + 1} de ${recipients.length}...`,
      );
      try {
        const response = await fetch("/api/whatsapp/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messageType: "reminder",
            phone: alert.phone,
            studentName: alert.studentName,
            amount: 0,
            month: getMonthLabel(selectedMonth),
            concept: "Pensión",
            paymentMethod: "",
            balance: Number(alert.remaining_balance),
            change: 0,
            receiptUrl: "",
          }),
        });
        const result = (await response.json()) as {
          success?: boolean;
          error?: string;
        };
        if (!response.ok || !result.success) {
          throw new Error(result.error || "No se pudo enviar el recordatorio.");
        }
        sent += 1;
      } catch (error) {
        failures.push(
          `${alert.studentName}: ${
            error instanceof Error ? error.message : "Error de conexión."
          }`,
        );
      }
    }

    const withoutPhone = alerts.length - recipients.length;
    setNotificationHasErrors(failures.length > 0 || withoutPhone > 0);
    setNotificationMessage(
      `Recordatorios enviados: ${sent} de ${recipients.length}.` +
        (withoutPhone ? ` Sin celular registrado: ${withoutPhone}.` : "") +
        (failures.length ? ` Fallidos: ${failures.length}.` : ""),
    );
    setNotificationProgress("");
    setIsNotifying(false);
  }

  const paymentMethodsTotal = summary.cashRevenue + summary.transferRevenue;
  const cashShare =
    paymentMethodsTotal > 0
      ? (summary.cashRevenue / paymentMethodsTotal) * 100
      : 0;
  const transferShare =
    paymentMethodsTotal > 0
      ? (summary.transferRevenue / paymentMethodsTotal) * 100
      : 0;
  const collectionPercentage =
    summary.expectedRevenue > 0
      ? (summary.monthlyRevenue / summary.expectedRevenue) * 100
      : 0;

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <header className="mb-9 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-200 dark:shadow-indigo-950/40">
              <svg
                aria-hidden="true"
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
                viewBox="0 0 24 24"
              >
                <path d="m3 9 9-6 9 6v11H3V9Z" />
                <path d="M9 20v-6h6v6M3 10h18" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
                Administración escolar
              </p>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Dashboard
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/caja"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 dark:focus:ring-indigo-900"
            >
              + Ir a cobrar
            </Link>
            <button
              type="button"
              onClick={() => void notifyOverdueBalances()}
              disabled={isNotifying || isLoading || alerts.length === 0}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
            >
              {isNotifying
                ? notificationProgress || "Enviando recordatorios..."
                : `Notificar saldos morosos por WhatsApp${alerts.length ? ` (${alerts.length})` : ""}`}
            </button>
            <div
              className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              role="status"
              aria-live="polite"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isConnected ? "bg-emerald-500" : "bg-amber-400"
                }`}
              />
              {isConnected ? "Datos en vivo" : "Conectando"}
            </div>
            <button
              type="button"
              onClick={() => {
                setIsLoading(true);
                void loadDashboard();
              }}
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition-all duration-200 hover:border-indigo-200 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-800 dark:hover:text-indigo-300"
            >
              <Icon
                name="refresh"
                className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
              />
              Actualizar
            </button>
          </div>
        </header>

        <div className="mb-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-lg font-semibold">Resumen general</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Indicadores actualizados para el mes de{" "}
              <span className="font-medium capitalize text-slate-700 dark:text-slate-200">
                {monthLabel}
              </span>
              .
            </p>
          </div>
          <label className="flex items-center gap-3 text-sm font-medium text-slate-600 dark:text-slate-300">
            Mes consultado
            <input
              aria-label="Seleccionar mes del dashboard"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-indigo-500 dark:focus:ring-indigo-950"
              type="month"
              value={selectedMonth}
              max={currentMonth || undefined}
              onChange={(event) => {
                setMonthSelection({
                  currentMonth,
                  selectedMonth: event.target.value,
                });
                setIsLoading(true);
                setNotificationMessage("");
              }}
            />
          </label>
        </div>

        {notificationMessage && (
          <div
            className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
              notificationHasErrors
                ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-300"
                : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300"
            }`}
            role="status"
          >
            {notificationMessage}
          </div>
        )}

        {(errorMessage || connectionError) && (
          <div
            className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300"
            role="alert"
          >
            {errorMessage || connectionError}
          </div>
        )}

        <section
          aria-label="Indicadores clave"
          aria-busy={isLoading}
          className="mb-8 grid gap-5 sm:grid-cols-2 2xl:grid-cols-4"
        >
          <article className="rounded-2xl border border-slate-100 bg-white p-5 text-slate-900 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  Total estudiantes matriculados
                </p>
                <p className="mt-4 text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                  {isLoading ? "—" : summary.studentCount.toLocaleString("es-EC")}
                </p>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  Estudiantes registrados
                </p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Icon name="students" />
              </span>
            </div>
          </article>

          <article className="rounded-2xl border border-slate-100 bg-white p-5 text-slate-900 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  Recaudación del mes
                </p>
                <p className="mt-4 text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                  {isLoading ? "—" : formatCurrency(summary.monthlyRevenue)}
                </p>
                {summary.expectedRevenue > 0 || isLoading ? (
                  <>
                    <div className="mt-4 flex items-center justify-between gap-3 text-xs">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                        {isLoading ? "—" : `${collectionPercentage.toFixed(0)}%`}{" "}
                        del esperado
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Meta{" "}
                        {isLoading
                          ? "—"
                          : formatCurrency(summary.expectedRevenue)}
                      </span>
                    </div>
                    <div
                      className="mt-2 h-2 overflow-hidden rounded-full bg-emerald-100 dark:bg-slate-800"
                      role="progressbar"
                      aria-label="Porcentaje de recaudación sobre el total esperado"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.min(
                        100,
                        Math.round(collectionPercentage),
                      )}
                    >
                      <span
                        className="block h-full rounded-full bg-emerald-500 transition-[width] duration-300"
                        style={{
                          width: `${isLoading ? 0 : Math.min(100, collectionPercentage)}%`,
                        }}
                      />
                    </div>
                  </>
                ) : (
                  <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                    Sin pensiones generadas para este mes
                  </p>
                )}
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Icon name="revenue" />
              </span>
            </div>
          </article>

          <article className="rounded-2xl border border-slate-100 bg-white p-5 text-slate-900 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  Pendiente por cobrar / morosidad
                </p>
                <p className="mt-4 text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                  {isLoading ? "—" : formatCurrency(summary.pendingBalance)}
                </p>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  Saldo pendiente de {monthLabel}
                </p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300">
                <Icon name="pending" />
              </span>
            </div>
          </article>

          <article className="rounded-2xl border border-slate-100 bg-white p-5 text-slate-900 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  Efectivo vs transferencia
                </p>
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  Recaudación por método
                </p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300">
                <Icon name="transfer" />
              </span>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4 text-sm">
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
                  Efectivo
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {isLoading ? "—" : formatCurrency(summary.cashRevenue)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 text-sm">
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-violet-400" />
                  Transferencia
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {isLoading ? "—" : formatCurrency(summary.transferRevenue)}
                </span>
              </div>
              <div
                aria-label={`Efectivo ${cashShare.toFixed(0)}%, transferencia ${(
                  transferShare
                ).toFixed(0)}%`}
                className="flex h-2 overflow-hidden rounded-full bg-violet-100 dark:bg-slate-800"
              >
                <span
                  className="rounded-full bg-indigo-500 transition-[width] duration-300"
                  style={{ width: `${isLoading ? 0 : cashShare}%` }}
                />
                <span
                  className="rounded-full bg-violet-400 transition-[width] duration-300"
                  style={{ width: `${isLoading ? 0 : transferShare}%` }}
                />
              </div>
            </div>
          </article>
        </section>

        <section
          aria-labelledby="pending-payments-title"
          className="overflow-hidden rounded-2xl border border-slate-100 bg-white text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
        >
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300">
                <Icon name="alert" />
              </span>
              <div>
                <h2
                  id="pending-payments-title"
                  className="font-semibold text-slate-900 dark:text-slate-100"
                >
                  Alertas de saldos y abonos
                </h2>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                  Morosidad y abonos pendientes de {monthLabel}
                </p>
              </div>
            </div>
            <Link
              className="text-sm font-semibold text-indigo-600 transition-colors hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300"
              href="/caja"
            >
              Ir a caja <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50/80 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                <tr>
                  <th className="px-6 py-3.5 font-semibold">Estudiante</th>
                  <th className="px-6 py-3.5 font-semibold">Detalle</th>
                  <th className="px-6 py-3.5 font-semibold">Estado</th>
                  <th className="px-6 py-3.5 font-semibold">Fecha</th>
                  <th className="px-6 py-3.5 font-semibold">Método</th>
                  <th className="px-6 py-3.5 text-right font-semibold">
                    Abono
                  </th>
                  <th className="px-6 py-3.5 text-right font-semibold">
                    Saldo pendiente
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {isLoading ? (
                  <tr>
                    <td
                      className="px-6 py-12 text-center text-slate-500 dark:text-slate-400"
                      colSpan={7}
                    >
                      Cargando alertas de pagos...
                    </td>
                  </tr>
                ) : alerts.length === 0 ? (
                  <tr>
                    <td className="px-6 py-12 text-center" colSpan={7}>
                      <p className="font-medium text-slate-700 dark:text-slate-200">
                        No hay saldos pendientes para este mes
                      </p>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        Las pensiones sin pagar o con abono parcial aparecerán aquí.
                      </p>
                    </td>
                  </tr>
                ) : (
                  alerts.slice(0, 8).map((payment) => {
                    const pendingBalance =
                      payment.remaining_balance === null
                        ? getPendingBalance(payment.concept)
                        : Number(payment.remaining_balance);
                    const concept = payment.concept || "Abono parcial";

                    return (
                      <tr
                        key={payment.id}
                        className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/50"
                      >
                        <td className="whitespace-nowrap px-6 py-4 font-semibold text-slate-900 dark:text-slate-100">
                          {payment.studentName}
                        </td>
                        <td className="max-w-64 px-6 py-4">
                          <span className="block truncate text-slate-600 dark:text-slate-300">
                            {concept}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-6 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wide ${
                              payment.status === "Abonado"
                                ? "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900/70 dark:bg-indigo-950/50 dark:text-indigo-300"
                                : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-300"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                payment.status === "Abonado"
                                  ? "bg-indigo-500"
                                  : "bg-amber-500"
                              }`}
                            />
                            {payment.status}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-slate-500 dark:text-slate-400">
                          {payment.displayCreatedAt ?? "Sin pago registrado"}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-slate-600 dark:text-slate-300">
                          {!payment.payment_method
                            ? "—"
                            : payment.payment_method.toLowerCase() === "transferencia"
                              ? "Transferencia"
                              : "Efectivo"}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-right font-medium text-slate-700 dark:text-slate-200">
                          {formatCurrency(Number(payment.amount ?? 0))}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-right">
                          {pendingBalance === null
                            ? (
                              <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                Sin saldo informado
                              </span>
                            ) : pendingBalance > 0 ? (
                              <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-300">
                                {formatCurrency(pendingBalance)}
                              </span>
                            ) : (
                              <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                Sin saldo pendiente
                              </span>
                            )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
