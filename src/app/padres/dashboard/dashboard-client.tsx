"use client";

import { useMemo } from "react";
import {
  useCurrentMonthSnapshot,
  useInstitutionSettings,
} from "@/lib/institution-settings";
import { getPaymentCreditBalance } from "@/lib/payment-credit-balance";
import type {
  ParentPortalPayment,
  ParentPortalStudent,
} from "../portal-data";
import ParentPortalLogoutButton from "./logout-button";

type Props = {
  student: ParentPortalStudent;
  payments: ParentPortalPayment[];
};

function formatCurrency(value: number) {
  return new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatMonth(value: string) {
  const [year, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("es-EC", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, 1));
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-EC", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getPendingBalance(payment: ParentPortalPayment, fee: number) {
  if (payment.remaining_balance !== null && payment.remaining_balance !== "") {
    const balance = Number(payment.remaining_balance);
    if (Number.isFinite(balance)) return balance;
  }
  const amount = Number(payment.amount);
  return Number.isFinite(amount) ? Math.max(0, fee - amount) : fee;
}

export default function ParentPortalDashboard({ student, payments }: Props) {
  const settings = useInstitutionSettings();
  const currentMonth = useCurrentMonthSnapshot();
  const monthlyFee = Math.max(
    0,
    (Number(student.monthly_fee) || 0) -
      (Number(student.discount_amount) || 0),
  );
  const creditBalance = useMemo(
    () => getPaymentCreditBalance([...payments].reverse()),
    [payments],
  );

  const periods = useMemo(() => {
    if (!currentMonth || !student.created_at) return [];
    const enrollmentPeriod = student.created_at.slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(enrollmentPeriod)) return [];

    const [startYear, startMonth] = enrollmentPeriod.split("-").map(Number);
    const [endYear, endMonth] = currentMonth.split("-").map(Number);
    const startIndex = startYear * 12 + startMonth - 1;
    const endIndex = endYear * 12 + endMonth - 1;
    if (startIndex > endIndex) return [];

    return Array.from({ length: endIndex - startIndex + 1 }, (_, index) => {
      const monthDate = new Date(
        Math.floor((startIndex + index) / 12),
        (startIndex + index) % 12,
        1,
      );
      const month = monthDate.getMonth() + 1;
      return `${monthDate.getFullYear()}-${String(month).padStart(2, "0")}`;
    }).filter((period) =>
      settings.activePensionMonths.includes(Number(period.slice(5, 7))),
    );
  }, [currentMonth, settings.activePensionMonths, student.created_at]);

  const latestPaymentByPeriod = useMemo(() => {
    const latest = new Map<string, ParentPortalPayment>();
    for (const payment of payments) {
      if (payment.payment_period && !latest.has(payment.payment_period)) {
        latest.set(payment.payment_period, payment);
      }
    }
    return latest;
  }, [payments]);

  const periodStatuses = periods.map((period) => {
    const payment = latestPaymentByPeriod.get(period);
    const pending = payment ? getPendingBalance(payment, monthlyFee) : monthlyFee;
    const status =
      pending <= 0
        ? "Pagado"
        : payment
          ? "Abono parcial"
          : "Pendiente";
    return { period, payment, pending, status };
  });
  const totalPending = periodStatuses.reduce(
    (total, period) => total + period.pending,
    0,
  );
  const paidCount = periodStatuses.filter(
    (period) => period.status === "Pagado",
  ).length;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-indigo-600">EduControl · Padres</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Estado de cuenta
          </h1>
        </div>
        <ParentPortalLogoutButton />
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <p className="text-sm font-medium text-slate-500">Estudiante</p>
        <h2 className="mt-1 text-xl font-bold text-slate-950">
          {student.full_name}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {student.grade_level || "Curso no especificado"}
        </p>
      </section>

      <section
        aria-label="Resumen de cuenta"
        className="mt-4 grid gap-3 sm:grid-cols-3"
      >
        <SummaryCard
          label="Períodos pagados"
          value={`${paidCount}`}
          detail="Desde la matrícula"
          accent="emerald"
        />
        <SummaryCard
          label="Saldo pendiente"
          value={formatCurrency(totalPending)}
          detail={`${periodStatuses.filter((period) => period.pending > 0).length} períodos con saldo`}
          accent="amber"
        />
        <SummaryCard
          label="Saldo a favor"
          value={formatCurrency(creditBalance)}
          detail="Disponible para futuras pensiones"
          accent="indigo"
        />
      </section>

      <section className="mt-8">
        <div className="mb-3">
          <h2 className="text-lg font-bold text-slate-950">Detalle mensual</h2>
          <p className="mt-1 text-sm text-slate-500">
            Consulta períodos pagados, pendientes y abonos.
          </p>
        </div>
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {periodStatuses.length === 0 ? (
            <p className="p-5 text-sm text-slate-600">
              No hay períodos de pensión habilitados para mostrar.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {periodStatuses.map(({ period, pending, status }) => (
                <li
                  className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5"
                  key={period}
                >
                  <div>
                    <p className="font-semibold capitalize text-slate-900">
                      {formatMonth(period)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{status}</p>
                  </div>
                  <p
                    className={`shrink-0 text-sm font-bold ${
                      pending > 0 ? "text-amber-700" : "text-emerald-700"
                    }`}
                  >
                    {pending > 0 ? formatCurrency(pending) : "Completo"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="mt-8">
        <div className="mb-3">
          <h2 className="text-lg font-bold text-slate-950">
            Historial de comprobantes
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Pagos registrados por la institución para este estudiante.
          </p>
        </div>
        {payments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            Aún no hay pagos registrados.
          </div>
        ) : (
          <ul className="space-y-3">
            {payments.map((payment) => (
              <li
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
                key={payment.id}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-950">
                      {payment.concept || "Pago registrado"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDate(payment.created_at)}
                      {payment.payment_period
                        ? ` · ${formatMonth(payment.payment_period)}`
                        : ""}
                    </p>
                  </div>
                  <p className="text-lg font-bold text-slate-950">
                    {formatCurrency(Number(payment.amount) || 0)}
                  </p>
                </div>
                <details className="mt-4 border-t border-slate-100 pt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-indigo-700">
                    Ver comprobante
                  </summary>
                  <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                    <ReceiptDetail label="Estudiante" value={student.full_name} />
                    <ReceiptDetail
                      label="Método de pago"
                      value={payment.payment_method || "No especificado"}
                    />
                    <ReceiptDetail
                      label="Período"
                      value={
                        payment.payment_period
                          ? formatMonth(payment.payment_period)
                          : "No aplica"
                      }
                    />
                    <ReceiptDetail
                      label="Saldo pendiente"
                      value={formatCurrency(
                        Math.max(0, getPendingBalance(payment, monthlyFee)),
                      )}
                    />
                  </dl>
                  <button
                    className="mt-4 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 print:hidden"
                    type="button"
                    onClick={() => window.print()}
                  >
                    Imprimir comprobante
                  </button>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  detail,
  accent,
}: {
  label: string;
  value: string;
  detail: string;
  accent: "emerald" | "amber" | "indigo";
}) {
  const styles = {
    emerald: "border-emerald-100 bg-emerald-50 text-emerald-950",
    amber: "border-amber-100 bg-amber-50 text-amber-950",
    indigo: "border-indigo-100 bg-indigo-50 text-indigo-950",
  }[accent];

  return (
    <article className={`rounded-2xl border p-4 sm:p-5 ${styles}`}>
      <p className="text-xs font-semibold opacity-75">{label}</p>
      <p className="mt-2 text-2xl font-bold">{value}</p>
      <p className="mt-1 text-xs opacity-70">{detail}</p>
    </article>
  );
}

function ReceiptDetail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 font-medium capitalize text-slate-800">{value}</dd>
    </div>
  );
}
