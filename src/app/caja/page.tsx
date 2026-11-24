"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { registerCajaPayment } from "./actions";
import { getActiveSchoolId } from "@/lib/school-context";
import { getPaymentCreditBalance } from "@/lib/payment-credit-balance";
import TableSkeleton from "@/components/TableSkeleton";
import {
  type InstitutionSettings,
  getSimulatedCurrentMonthSnapshot,
  getSchoolLevel,
  useCurrentMonthSnapshot,
  useInstitutionSettings,
} from "@/lib/institution-settings";

type PaymentMethod = "Efectivo" | "Transferencia";
type PaymentMethodValue = "efectivo" | "transferencia";
type PaymentType = "Atrasado" | "Mes Actual" | "Adelanto";

type Student = {
  id: string;
  full_name: string;
  cedula_or_id: string;
  guardian_phone: string | null;
  created_at: string | null;
  grade_level: string | null;
  monthly_fee: number;
  discount_amount: number;
  scholarship_name: string | null;
};

type Payment = {
  id: string;
  student_id: string;
  amount: number;
  concept: string;
  payment_period: string | null;
  payment_type: PaymentType | null;
  remaining_balance: number | string | null;
  payment_method: PaymentMethod | PaymentMethodValue;
  created_at: string;
  students: { full_name: string } | { full_name: string }[] | null;
};

type StudentPeriodPayments = {
  studentId: string;
  balances: Record<string, number>;
  conceptBalances: Record<string, number>;
  creditBalance: number;
};

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inputClassName =
  "mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500 dark:focus:ring-indigo-950";

const paymentConcepts = ["Pensión Mes Actual", "Matrícula"] as const;
type PaymentConcept = (typeof paymentConcepts)[number];
const demoReceiptUrl = "https://educontrol.app/recibos/demo.pdf";

const paymentMethodValues: Record<PaymentMethod, PaymentMethodValue> = {
  Efectivo: "efectivo",
  Transferencia: "transferencia",
};

function formatCurrency(value: number) {
  return currency.format(value);
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function getNetTuition(
  student: Student,
  monthlyFee = Number(student.monthly_fee) || 0,
) {
  const discount = Number(student.discount_amount) || 0;

  return Math.max(
    0,
    Math.round((monthlyFee - discount + Number.EPSILON) * 100) / 100,
  );
}

function getBaseMonthlyFee(
  student: Student,
  settings: InstitutionSettings,
) {
  const level = getSchoolLevel(student.grade_level);
  return (
    (level ? settings.pensionFees[level] : null) ??
    (Number(student.monthly_fee) || 0)
  );
}

function getSuggestedAmount(
  student: Student,
  paymentConcept: string,
  settings: InstitutionSettings,
) {
  const level = getSchoolLevel(student.grade_level);
  const netTuition = getNetTuition(student, getBaseMonthlyFee(student, settings));

  if (paymentConcept === "Pensión Mes Actual") {
    return netTuition;
  }

  if (paymentConcept === "Matrícula") {
    return level ? settings.enrollmentFees[level] ?? 60 : 60;
  }

  return null;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-EC", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatPaymentPeriod(value: string) {
  const match = value.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!match) return value;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const label = new Intl.DateTimeFormat("es-EC", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, 1));

  return `${label.charAt(0).toLocaleUpperCase("es-EC")}${label.slice(1)}`;
}

function getPaymentPeriodOptions(
  activeMonths: number[],
  enrollmentDate: string | null,
  currentMonth: string,
) {
  const enrollmentPeriod = enrollmentDate?.slice(0, 7);
  const validEnrollmentPeriod =
    enrollmentPeriod && /^\d{4}-(0[1-9]|1[0-2])$/.test(enrollmentPeriod)
      ? enrollmentPeriod
      : null;

  if (!validEnrollmentPeriod || !currentMonth) return [];

  const [startYear, startMonth] = validEnrollmentPeriod.split("-").map(Number);
  const [endYear, endMonth] = currentMonth.split("-").map(Number);
  if (
    !Number.isInteger(startYear) ||
    !Number.isInteger(startMonth) ||
    !Number.isInteger(endYear) ||
    !Number.isInteger(endMonth) ||
    validEnrollmentPeriod > currentMonth
  ) {
    return [];
  }

  const startIndex = startYear * 12 + startMonth - 1;
  const endIndex = endYear * 12 + endMonth - 1;
  return Array.from({ length: endIndex - startIndex + 1 }, (_, index) => {
    const date = new Date(
      Math.floor((startIndex + index) / 12),
      (startIndex + index) % 12,
      1,
    );
    const month = date.getMonth() + 1;
    const value = `${date.getFullYear()}-${String(month).padStart(2, "0")}`;
    return { month, value, label: formatPaymentPeriod(value) };
  })
    .filter((period) => activeMonths.includes(period.month))
    .map(({ value, label }) => ({ value, label }));
}

function getPaymentType(
  period: string,
  currentPeriod: string,
): PaymentType {
  if (period < currentPeriod) return "Atrasado";
  if (period > currentPeriod) return "Adelanto";
  return "Mes Actual";
}

function getPeriodOptionStatus(
  period: string,
  currentMonth: string,
  periodBalances: Record<string, number> | null,
) {
  if (!currentMonth || periodBalances === null) return "";

  const balance = periodBalances[period];
  if (balance !== undefined) {
    if (balance > 0) return `Saldo pendiente ${formatCurrency(balance)}`;
    if (balance < 0) return `Saldo a favor ${formatCurrency(Math.abs(balance))}`;
    return "Pagado";
  }

  if (period === currentMonth) {
    return "Mes Actual";
  }

  return getPaymentType(period, currentMonth);
}

function getPeriodOpeningBalance(
  conceptTotal: number,
  periodBalances: Record<string, number> | null,
  period: string,
  creditBalance: number,
) {
  if (!periodBalances) return conceptTotal;

  const periodBalance = periodBalances[period] ?? conceptTotal;
  if (periodBalance < 0) return periodBalance;

  return roundMoney(periodBalance - Math.min(creditBalance, periodBalance));
}

function getBasePaymentConcept(concept: string) {
  return paymentConcepts.find(
    (paymentConcept) =>
      concept === paymentConcept || concept.startsWith(`${paymentConcept} (`),
  );
}

function getPaymentRemainingBalance(
  amount: number | string | null,
  remainingBalance: number | string | null,
  concept: string | null,
  conceptAmount: number,
) {
  if (remainingBalance !== null && remainingBalance !== "") {
    const balance = Number(remainingBalance);
    if (!Number.isFinite(balance)) {
      throw new Error("Se encontró un saldo de pago no válido.");
    }
    return roundMoney(balance);
  }

  const pendingMatch = concept?.match(
    /saldo pendiente:\s*\$?\s*([\d,]+(?:\.\d{1,2})?)/i,
  );
  if (pendingMatch) {
    const pending = Number(pendingMatch[1].replace(/,/g, ""));
    if (!Number.isFinite(pending)) {
      throw new Error("Se encontró un saldo pendiente no válido.");
    }
    return roundMoney(pending);
  }

  const paid = Number(amount);
  if (amount === null || amount === "" || !Number.isFinite(paid)) {
    throw new Error("Se encontró un monto de pago no válido.");
  }
  return Math.max(0, roundMoney(conceptAmount - paid));
}

export default function CajaPage() {
  const institutionSettings = useInstitutionSettings();
  const [students, setStudents] = useState<Student[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [search, setSearch] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [isStudentSearchOpen, setIsStudentSearchOpen] = useState(false);
  const [activeStudentIndex, setActiveStudentIndex] = useState(-1);
  const [isLoadingStudents, setIsLoadingStudents] = useState(Boolean(supabase));
  const [studentsError, setStudentsError] = useState(
    supabase
      ? ""
      : "Configura las variables de entorno para conectar con Supabase.",
  );
  const [concept, setConcept] = useState<PaymentConcept>(paymentConcepts[0]);
  const currentMonth = useCurrentMonthSnapshot();
  const [selectedPaymentPeriod, setSelectedPaymentPeriod] = useState("");
  const [amount, setAmount] = useState("");
  const [studentPeriodPayments, setStudentPeriodPayments] =
    useState<StudentPeriodPayments | null>(null);
  const [periodHistoryRefresh, setPeriodHistoryRefresh] = useState(0);
  const [periodPaymentStatus, setPeriodPaymentStatus] = useState<
    "idle" | "loading" | "none" | "partial" | "paid" | "advance" | "error"
  >("idle");
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("Efectivo");
  const [isLoading, setIsLoading] = useState(Boolean(supabase));
  const [isSaving, setIsSaving] = useState(false);
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const [errorMessage, setErrorMessage] = useState(
    supabase
      ? ""
      : "Configura NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY para conectar Supabase.",
  );
  const [successMessage, setSuccessMessage] = useState("");
  const [showConfirmation, setShowConfirmation] = useState(false);
  const studentSearchRequest = useRef(0);
  const periodPaymentRequest = useRef(0);
  const paymentPeriodRef = useRef("");
  const lastSuggestedAmount = useRef("");
  const studentSearchContainerRef = useRef<HTMLDivElement>(null);
  const studentSearchInputRef = useRef<HTMLInputElement>(null);

  const searchStudents = useCallback(
    async (searchTerm: string, requestId: number) => {
      if (!supabase) {
        setStudentsError(
          "Configura las variables de entorno para conectar con Supabase.",
        );
        setIsLoadingStudents(false);
        return;
      }

      setIsLoadingStudents(true);
      setStudentsError("");

      // Exclude PostgREST filter syntax and wildcard characters from user input.
      const safeSearchTerm = searchTerm
        .trim()
        .replace(/[^\p{L}\p{N}\s-]/gu, " ")
        .replace(/\s+/g, " ")
        .trim();

      if (safeSearchTerm.length < 2) {
        if (requestId === studentSearchRequest.current) {
          setStudents([]);
          setStudentsError("");
          setIsLoadingStudents(false);
          setActiveStudentIndex(-1);
        }
        return;
      }

      let schoolId: string;
      try {
        schoolId = await getActiveSchoolId();
      } catch (error) {
        if (requestId === studentSearchRequest.current) {
          setStudentsError(
            error instanceof Error
              ? error.message
              : "No se pudo validar el colegio del usuario.",
          );
          setIsLoadingStudents(false);
        }
        return;
      }

      const query = supabase
        .from("students")
        .select(
          "id, full_name, cedula_or_id, guardian_phone, created_at, grade_level, monthly_fee, discount_amount, scholarship_name",
        )
        .eq("school_id", schoolId)
        .order("full_name")
        .limit(10);

      const filteredQuery = query.or(
        `full_name.ilike.%${safeSearchTerm}%,cedula_or_id.ilike.%${safeSearchTerm}%`,
      );

      const { data, error } = await filteredQuery;

      if (requestId !== studentSearchRequest.current) return;

      if (error) {
        setStudentsError(`No se pudieron buscar estudiantes: ${error.message}`);
        setStudents([]);
      } else {
        setStudents(data ?? []);
      }

      setActiveStudentIndex(-1);
      setIsLoadingStudents(false);
    },
    [],
  );

  const loadPayments = useCallback(async () => {
    if (!supabase) {
      return;
    }

    try {
      const schoolId = await getActiveSchoolId();
      const { data, error } = await supabase
        .from("payments")
        .select(
          "id, student_id, amount, concept, payment_period, payment_type, remaining_balance, payment_method, created_at, students(full_name)",
        )
        .eq("school_id", schoolId)
        .order("created_at", { ascending: false })
        .limit(5);

      if (error) {
        setErrorMessage(
          `No se pudieron cargar los últimos pagos: ${error.message}`,
        );
        setIsLoading(false);
        return;
      }

      setPayments(data ?? []);
      setIsLoading(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudo validar el colegio del usuario.",
      );
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client) return;

    let isActive = true;
    let channel: ReturnType<typeof client.channel> | null = null;
    const initializePayments = async () => {
      try {
        const schoolId = await getActiveSchoolId();
        if (!isActive) return;

        const { data: paymentData, error: paymentError } = await client
          .from("payments")
          .select(
            "id, student_id, amount, concept, payment_period, payment_type, remaining_balance, payment_method, created_at, students(full_name)",
          )
          .eq("school_id", schoolId)
          .order("created_at", { ascending: false })
          .limit(5);

        if (!isActive) return;
        if (paymentError) {
          setErrorMessage(
            `No se pudieron cargar los últimos pagos: ${paymentError.message}`,
          );
          setIsLoading(false);
          return;
        }

        setPayments(paymentData ?? []);
        setIsLoading(false);

        channel = client
          .channel("caja-payments")
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "payments",
              filter: `school_id=eq.${schoolId}`,
            },
            () => {
              void loadPayments();
            },
          )
          .subscribe((status) => {
            setIsRealtimeConnected(status === "SUBSCRIBED");
            if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
              setErrorMessage(
                "No se pudo establecer la actualización en tiempo real de los pagos.",
              );
            }
          });
      } catch (error) {
        if (isActive) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "No se pudo validar el colegio del usuario.",
          );
          setIsLoading(false);
        }
      }
    };

    void initializePayments();

    return () => {
      isActive = false;
      if (channel) void client.removeChannel(channel);
    };
  }, [loadPayments]);

  useEffect(() => {
    const requestId = ++studentSearchRequest.current;
    if (
      !isStudentSearchOpen ||
      selectedStudent ||
      search.trim().length < 2
    ) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void searchStudents(search, requestId);
    }, 300);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [isStudentSearchOpen, search, searchStudents, selectedStudent]);

  useEffect(() => {
    function closeSearchOnOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !studentSearchContainerRef.current?.contains(event.target)
      ) {
        setIsStudentSearchOpen(false);
        setActiveStudentIndex(-1);
      }
    }

    document.addEventListener("pointerdown", closeSearchOnOutsideClick);
    return () => {
      document.removeEventListener("pointerdown", closeSearchOnOutsideClick);
    };
  }, []);

  const effectiveConcept = concept;
  const isTuitionPayment = concept === paymentConcepts[0];
  const paymentPeriodOptions = useMemo(
    () =>
      selectedStudent
        ? getPaymentPeriodOptions(
            institutionSettings.activePensionMonths,
            selectedStudent.created_at,
            currentMonth,
          )
        : [],
    [
      institutionSettings.activePensionMonths,
      selectedStudent,
      currentMonth,
    ],
  );
  const paymentPeriod = paymentPeriodOptions.some(
    (option) => option.value === selectedPaymentPeriod,
  )
    ? selectedPaymentPeriod
    : paymentPeriodOptions.some((option) => option.value === currentMonth)
      ? currentMonth
      : paymentPeriodOptions[paymentPeriodOptions.length - 1]?.value ?? "";
  const effectivePaymentPeriod = paymentPeriod;
  const studentPeriodBalances =
    selectedStudent &&
    studentPeriodPayments?.studentId === selectedStudent.id
      ? studentPeriodPayments.balances
      : null;
  const studentConceptBalances =
    selectedStudent &&
    studentPeriodPayments?.studentId === selectedStudent.id
      ? studentPeriodPayments.conceptBalances
      : null;
  const studentCreditBalance =
    selectedStudent &&
    studentPeriodPayments?.studentId === selectedStudent.id
      ? studentPeriodPayments.creditBalance
      : 0;
  const suggestedPaymentPeriod =
    paymentPeriodOptions.find((option) => option.value === currentMonth) ??
    paymentPeriodOptions.find(
      (option) => (studentPeriodBalances?.[option.value] ?? 1) > 0,
    ) ??
    paymentPeriodOptions.at(-1);
  const overduePeriods = useMemo(() => {
    if (!selectedStudent || !currentMonth || studentPeriodBalances === null) {
      return null;
    }

    let remainingCredit = studentCreditBalance;
    return paymentPeriodOptions
      .filter((option) => {
        if (option.value >= currentMonth) return false;

        const registeredBalance = studentPeriodBalances[option.value];
        if (registeredBalance !== undefined && registeredBalance < 0) {
          return false;
        }

        const due =
          registeredBalance ??
          getNetTuition(
            selectedStudent,
            getBaseMonthlyFee(selectedStudent, institutionSettings),
          );
        const appliedCredit = Math.min(remainingCredit, Math.max(0, due));
        remainingCredit = roundMoney(remainingCredit - appliedCredit);
        return roundMoney(due - appliedCredit) > 0;
      })
      .map((option) => option.label);
  }, [
    currentMonth,
    institutionSettings,
    paymentPeriodOptions,
    selectedStudent,
    studentCreditBalance,
    studentPeriodBalances,
  ]);
  const selectedScholarshipPolicy = selectedStudent
    ? institutionSettings.scholarships.find(
        (scholarship) =>
          scholarship.name === selectedStudent.scholarship_name,
      )
    : undefined;
  const paymentType =
    isTuitionPayment && effectivePaymentPeriod && currentMonth
      ? getPaymentType(effectivePaymentPeriod, currentMonth)
      : null;
  const periodHistoryLoaded = studentPeriodBalances !== null;
  const selectedPeriodBalance =
    studentPeriodBalances &&
    Object.prototype.hasOwnProperty.call(
      studentPeriodBalances,
      effectivePaymentPeriod,
    )
      ? studentPeriodBalances[effectivePaymentPeriod]
      : undefined;
  const selectedPeriodIsRegistered = selectedPeriodBalance !== undefined;
  const conceptTotal = selectedStudent
    ? getSuggestedAmount(selectedStudent, concept, institutionSettings)
    : null;
  const periodOpeningBalance =
    conceptTotal === null
      ? null
      : isTuitionPayment && effectivePaymentPeriod
        ? getPeriodOpeningBalance(
            conceptTotal,
            studentPeriodBalances,
            effectivePaymentPeriod,
            studentCreditBalance,
          )
        : (studentConceptBalances?.[effectiveConcept] ?? conceptTotal);
  const paymentDue =
    periodOpeningBalance === null ? null : Math.max(0, periodOpeningBalance);
  const amountBeforeCredit =
    isTuitionPayment && effectivePaymentPeriod && conceptTotal !== null
      ? Math.max(
          0,
          studentPeriodBalances?.[effectivePaymentPeriod] ?? conceptTotal,
        )
      : 0;
  const appliedCreditEstimate =
    isTuitionPayment && studentPeriodBalances !== null
      ? Math.min(studentCreditBalance, amountBeforeCredit)
      : 0;
  const canPayWithCredit =
    isTuitionPayment && appliedCreditEstimate > 0 && paymentDue === 0;
  const selectedPeriodCoveredByCredit =
    canPayWithCredit && selectedPeriodBalance === undefined;
  const selectedPeriodIsOverdue =
    periodHistoryLoaded &&
    Boolean(
      effectivePaymentPeriod &&
        currentMonth &&
        effectivePaymentPeriod < currentMonth,
    ) &&
    selectedPeriodBalance === undefined &&
    !selectedPeriodCoveredByCredit;
  const selectedPeriodStatusLabel =
    isTuitionPayment && periodPaymentStatus === "loading"
      ? "Consultando..."
      : isTuitionPayment && periodPaymentStatus === "error"
        ? "No verificado"
        : selectedPeriodCoveredByCredit
          ? "Cubierto con saldo a favor"
          : isTuitionPayment && periodPaymentStatus === "partial"
            ? `Saldo ${formatCurrency(selectedPeriodBalance ?? 0)}`
            : isTuitionPayment && periodPaymentStatus === "advance"
              ? `A favor ${formatCurrency(
                  Math.abs(selectedPeriodBalance ?? 0),
                )}`
              : isTuitionPayment && periodPaymentStatus === "paid"
                ? "Pagado"
                : selectedPeriodIsOverdue
                  ? "Atrasado"
                  : paymentType;
  const parsedAmount = Number(amount);
  const receivedAmount =
    amount.trim() !== "" && Number.isFinite(parsedAmount)
      ? roundMoney(parsedAmount)
      : 0;
  const isAmountValid =
    amount.trim() !== "" &&
    Number.isFinite(parsedAmount) &&
    receivedAmount >= 0 &&
    (receivedAmount > 0 || canPayWithCredit);
  const paymentAmount = receivedAmount;
  const changeDue = Math.max(0, roundMoney(receivedAmount - (paymentDue ?? 0)));
  const pendingBalance = Math.max(
    0,
    roundMoney((paymentDue ?? 0) - receivedAmount),
  );
  const cashChange =
    !isTuitionPayment && paymentMethod === "Efectivo" ? changeDue : 0;
  const unsupportedTransferExcess =
    !isTuitionPayment &&
    paymentMethod === "Transferencia" &&
    changeDue > 0;
  const estimatedRecordedAmount =
    cashChange > 0 ? paymentDue ?? 0 : receivedAmount;
  const advanceCredit =
    isTuitionPayment ? Math.max(0, roundMoney(receivedAmount - (paymentDue ?? 0))) : 0;
  const paymentDescription = [
    effectiveConcept,
    isTuitionPayment && effectivePaymentPeriod
      ? `(${formatPaymentPeriod(effectivePaymentPeriod)})`
      : null,
    pendingBalance > 0
      ? `(Abono parcial - Saldo pendiente: ${formatCurrency(pendingBalance)})`
      : null,
    advanceCredit > 0
      ? `(Adelanto - Saldo a favor: ${formatCurrency(advanceCredit)})`
      : null,
    cashChange > 0
      ? `(Pago completo - Cambio entregado: ${formatCurrency(cashChange)})`
      : null,
  ]
    .filter((part): part is string => Boolean(part))
    .join(" ");

  useEffect(() => {
    const suggestedAmount =
      paymentDue !== null && paymentDue > 0
        ? paymentDue.toFixed(2)
        : canPayWithCredit
          ? "0.00"
          : "";

    if (
      !selectedStudent ||
      amount === "" ||
      amount === lastSuggestedAmount.current
    ) {
      setAmount(suggestedAmount);
      lastSuggestedAmount.current = suggestedAmount;
    }
  }, [amount, canPayWithCredit, paymentDue, selectedStudent]);

  useEffect(() => {
    paymentPeriodRef.current = effectivePaymentPeriod;
  }, [effectivePaymentPeriod]);

  useEffect(() => {
    const requestId = ++periodPaymentRequest.current;
    const client = supabase;
    const student = selectedStudent;
    if (!client || !student) {
      return;
    }
    const activeClient: NonNullable<typeof supabase> = client;
    const activeStudent: Student = student;

    let active = true;

    async function loadStudentPeriodPayments() {
      const schoolId = await getActiveSchoolId();
      const pageSize = 1000;
      const firstPage = await activeClient
        .from("payments")
        .select(
          "id, student_id, amount, payment_period, remaining_balance, concept, created_at",
        )
        .eq("student_id", activeStudent.id)
        .eq("school_id", schoolId)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(0, pageSize - 1);

      if (!active || requestId !== periodPaymentRequest.current) return;

      if (firstPage.error) {
        setStudentPeriodPayments(null);
        setPeriodPaymentStatus("error");
        setErrorMessage(
          `No se pudieron consultar los pagos anteriores: ${firstPage.error.message}`,
        );
        return;
      }

      const payments = [...(firstPage.data ?? [])];
      for (
        let offset = pageSize;
        (firstPage.data ?? []).length === pageSize;
        offset += pageSize
      ) {
        const { data, error } = await activeClient
          .from("payments")
          .select(
            "id, student_id, amount, payment_period, remaining_balance, concept, created_at",
          )
          .eq("student_id", activeStudent.id)
          .eq("school_id", schoolId)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(offset, offset + pageSize - 1);

        if (!active || requestId !== periodPaymentRequest.current) return;

        if (error) {
          setStudentPeriodPayments(null);
          setPeriodPaymentStatus("error");
          setErrorMessage(
            `No se pudieron consultar los pagos anteriores: ${error.message}`,
          );
          return;
        }

        payments.push(...(data ?? []));
        if ((data ?? []).length < pageSize) break;
      }

      if (!active || requestId !== periodPaymentRequest.current) return;

      const { balances, conceptBalances } = payments.reduce<{
        balances: Record<string, number>;
        conceptBalances: Record<string, number>;
      }>(
        (history, payment) => {
          const baseConcept = getBasePaymentConcept(payment.concept ?? "");
          const conceptAmount = baseConcept
            ? (getSuggestedAmount(
                activeStudent,
                baseConcept,
                institutionSettings,
              ) ?? 0)
            : getNetTuition(
                activeStudent,
                getBaseMonthlyFee(activeStudent, institutionSettings),
              );
          const balance = getPaymentRemainingBalance(
            payment.amount,
            payment.remaining_balance,
            payment.concept,
            conceptAmount,
          );
          if (payment.payment_period) {
            history.balances[payment.payment_period] = balance;
          }
          if (baseConcept) {
            history.conceptBalances[baseConcept] = balance;
          }
          return history;
        },
        { balances: {}, conceptBalances: {} },
      );
      const targetPeriod = paymentPeriodRef.current;
      const targetBalance = balances[targetPeriod];
      const nextState: StudentPeriodPayments = {
        studentId: activeStudent.id,
        balances,
        conceptBalances,
        creditBalance: getPaymentCreditBalance(payments),
      };

      setStudentPeriodPayments(nextState);
      if (isTuitionPayment) {
        setPeriodPaymentStatus(
          targetBalance === undefined
            ? "none"
            : targetBalance > 0
              ? "partial"
              : targetBalance < 0
                ? "advance"
                : "paid",
        );
      } else {
        setPeriodPaymentStatus("idle");
      }
    }

    void loadStudentPeriodPayments().catch((error: unknown) => {
      if (!active || requestId !== periodPaymentRequest.current) return;
      setStudentPeriodPayments(null);
      setPeriodPaymentStatus("error");
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudieron procesar los pagos anteriores.",
      );
    });

    return () => {
      active = false;
    };
  }, [
    isTuitionPayment,
    institutionSettings,
    selectedStudent,
    periodHistoryRefresh,
  ]);

  function chooseStudent(student: Student) {
    setErrorMessage("");
    setSelectedStudent(student);
    setSearch(student.full_name);
    const availablePeriods = getPaymentPeriodOptions(
      institutionSettings.activePensionMonths,
      student.created_at,
      currentMonth,
    );
    const initialPeriod =
      availablePeriods.find((period) => period.value === currentMonth)?.value ??
      availablePeriods[availablePeriods.length - 1]?.value ??
      "";
    setSelectedPaymentPeriod(initialPeriod);
    setAmount("");
    setStudentPeriodPayments(null);
    setPeriodPaymentStatus(
      isTuitionPayment && availablePeriods.length > 0
        ? "loading"
        : "idle",
    );
    setIsStudentSearchOpen(false);
    setIsLoadingStudents(false);
    setActiveStudentIndex(-1);
  }

  function choosePaymentPeriod(period: string) {
    setErrorMessage("");
    setSelectedPaymentPeriod(period);
    paymentPeriodRef.current = period;
    setAmount("");

    const balances =
      selectedStudent &&
      studentPeriodPayments?.studentId === selectedStudent.id
        ? studentPeriodPayments.balances
        : null;
    if (!balances) {
      setPeriodPaymentStatus("loading");
      return;
    }

    const balance = balances[period];
    setPeriodPaymentStatus(
      balance === undefined
        ? "none"
        : balance > 0
          ? "partial"
          : balance < 0
            ? "advance"
            : "paid",
    );
  }

  function changeStudent() {
    setSelectedStudent(null);
    setSearch("");
    setSelectedPaymentPeriod("");
    setAmount("");
    setStudentPeriodPayments(null);
    setPeriodPaymentStatus("idle");
    setStudentsError("");
    setIsStudentSearchOpen(true);
    window.requestAnimationFrame(() => studentSearchInputRef.current?.focus());
  }

  function handleStudentSearchKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
  ) {
    if (event.key === "Escape") {
      setIsStudentSearchOpen(false);
      setActiveStudentIndex(-1);
      return;
    }

    if (!isStudentSearchOpen || students.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveStudentIndex((index) => (index + 1) % students.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveStudentIndex(
        (index) => (index <= 0 ? students.length : index) - 1,
      );
    } else if (event.key === "Enter" && isStudentSearchOpen) {
      event.preventDefault();
      if (activeStudentIndex >= 0 && students[activeStudentIndex]) {
        chooseStudent(students[activeStudentIndex]);
      }
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!supabase) {
      setErrorMessage(
        "Configura NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY para registrar pagos.",
      );
      return;
    }

    if (!selectedStudent || !isAmountValid) {
      setErrorMessage(
        "Selecciona un estudiante e ingresa un monto recibido válido.",
      );
      return;
    }

    if (
      isTuitionPayment &&
      (!periodHistoryLoaded ||
        periodPaymentStatus === "loading" ||
        periodPaymentStatus === "error")
    ) {
      setErrorMessage(
        periodPaymentStatus === "error"
          ? "No se pudo verificar el historial. Reintenta la consulta antes de registrar el pago."
          : "Espera a que se verifique el historial de pagos y saldo a favor.",
      );
      return;
    }

    if (
      isTuitionPayment &&
      !paymentPeriodOptions.some((option) => option.value === paymentPeriod)
    ) {
      setErrorMessage(
        selectedStudent.created_at
          ? "Selecciona un período habilitado desde la fecha de matrícula del estudiante."
          : "No se puede cobrar una pensión sin una fecha de matrícula registrada.",
      );
      return;
    }

    if (!selectedStudent.guardian_phone?.trim()) {
      setErrorMessage(
        "El estudiante no tiene registrado el celular de su representante. Actualiza sus datos antes de cobrar.",
      );
      return;
    }

    if (cashChange > 0 && (paymentDue ?? 0) === 0) {
      setErrorMessage(
        "No hay saldo pendiente para este período. Marca el excedente como adelanto para registrarlo.",
      );
      return;
    }

    if (unsupportedTransferExcess) {
      setErrorMessage(
        "El monto de una matrícula por transferencia no puede superar el valor pendiente.",
      );
      return;
    }

    if (!Number.isFinite(receivedAmount)) {
      setErrorMessage("El valor total del concepto no es válido.");
      return;
    }

    setShowConfirmation(true);
  }

  function resetPaymentForm() {
    setSelectedStudent(null);
    setSearch("");
    setAmount("");
    setStudentPeriodPayments(null);
    setPeriodPaymentStatus("idle");
    setConcept(paymentConcepts[0]);
    setSelectedPaymentPeriod("");
  }

  async function confirmPayment() {
    if (!supabase || !selectedStudent || conceptTotal === null) return;

    setIsSaving(true);
    setErrorMessage("");
    let paymentRegistered = false;

    try {
      const periodForPayment = isTuitionPayment ? paymentPeriod : null;
      const simulatedMonth = getSimulatedCurrentMonthSnapshot();
      const paymentDate = simulatedMonth
        ? `${simulatedMonth}-01T12:00:00.000Z`
        : undefined;
      if (
        isTuitionPayment &&
        !paymentPeriodOptions.some((option) => option.value === periodForPayment)
      ) {
        throw new Error(
          "El período seleccionado no es válido para la fecha de matrícula del estudiante.",
        );
      }

      const result = await registerCajaPayment({
        studentId: selectedStudent.id,
        concept: effectiveConcept,
        paymentPeriod: periodForPayment,
        amount: receivedAmount,
        baseAmount: roundMoney(conceptTotal),
        paymentMethod: paymentMethodValues[paymentMethod],
        referenceMonth: currentMonth,
        paymentDate,
      });

      if (!result.success) {
        paymentRegistered = result.committed ?? false;
        throw new Error(result.error);
      }

      paymentRegistered = true;
      const payment = result.payment;
      const whatsappResponse = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: payment.guardian_phone,
          studentName: selectedStudent.full_name,
          amount: roundMoney(payment.recorded_amount),
          month: periodForPayment
            ? formatPaymentPeriod(periodForPayment)
            : "No aplica",
          concept: effectiveConcept,
          paymentMethod,
          balance:
            payment.remaining_balance > 0
              ? payment.remaining_balance
              : payment.credit_balance > 0
                ? -payment.credit_balance
                : 0,
          change: payment.change_amount,
          receiptUrl: demoReceiptUrl,
        }),
      });
      const whatsappResult: { success?: boolean; error?: string } =
        await whatsappResponse.json();
      if (!whatsappResponse.ok || !whatsappResult.success) {
        throw new Error(
          whatsappResult.error || "No se pudo enviar el comprobante por WhatsApp.",
        );
      }

      setShowConfirmation(false);
      resetPaymentForm();
      setSuccessMessage(
        "Pago registrado correctamente y comprobante notificado al representante vía WhatsApp.",
      );
      await loadPayments();
    } catch (error) {
      setShowConfirmation(false);
      if (paymentRegistered) {
        resetPaymentForm();
        setErrorMessage(
          `El pago se registró, pero no se pudo notificar el comprobante por WhatsApp: ${
            error instanceof Error ? error.message : "Error de conexión."
          }`,
        );
        await loadPayments();
      } else {
        setErrorMessage(
          `No se pudo completar el registro: ${
            error instanceof Error ? error.message : "Error de conexión."
          }`,
        );
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-lg font-bold text-white shadow-lg shadow-indigo-200 dark:shadow-indigo-950/40">
              $
            </div>
            <div>
              <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">Administración</p>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Caja y cobros
              </h1>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            Registro de pagos del instituto
          </div>
        </header>

        {(errorMessage || successMessage) && (
          <div
            role={errorMessage ? "alert" : "status"}
            className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
              errorMessage
                ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300"
                : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300"
            }`}
          >
            {errorMessage || successMessage}
          </div>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 sm:p-7">
            <div className="mb-6">
              <h2 className="text-lg font-semibold">Registrar un pago</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Ingresa los datos del cobro y confirma la transacción.
              </p>
            </div>

            <form className="space-y-5" onSubmit={handleSubmit}>
              <div ref={studentSearchContainerRef} className="relative">
                {selectedStudent ? (
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-900/70 dark:bg-indigo-950/40 sm:p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-300">
                          Estudiante seleccionado
                        </p>
                        <p className="mt-1 text-lg font-bold text-indigo-950 dark:text-indigo-100">
                          {selectedStudent.full_name}
                        </p>
                        <p className="mt-1 text-sm text-indigo-800 dark:text-indigo-200">
                          Cédula: {selectedStudent.cedula_or_id}
                        </p>
                        <p className="mt-1 text-sm text-indigo-800 dark:text-indigo-200">
                          Curso: {selectedStudent.grade_level || "No asignado"}
                        </p>
                        <p className="mt-1 text-sm text-indigo-800 dark:text-indigo-200">
                          Beca: {selectedScholarshipPolicy?.name ||
                            selectedStudent.scholarship_name ||
                            "Ninguna"}
                        </p>
                        <p className="mt-3 text-sm font-semibold text-indigo-950 dark:text-indigo-100">
                          Pensión base:{" "}
                          {formatCurrency(
                            getBaseMonthlyFee(selectedStudent, institutionSettings),
                          )}
                        </p>
                        <p className="mt-1 text-sm text-indigo-800 dark:text-indigo-200">
                          Descuento:{" "}
                          {formatCurrency(Number(selectedStudent.discount_amount))}
                        </p>
                        <p className="mt-1 text-sm font-bold text-indigo-950 dark:text-indigo-100">
                          Pensión neta: {formatCurrency(getNetTuition(selectedStudent))}
                        </p>
                      </div>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-lg text-indigo-600 dark:bg-slate-900 dark:text-indigo-300">
                        ✓
                      </span>
                    </div>
                    <div className="mt-4 grid gap-3 rounded-xl border border-indigo-200/80 bg-white/80 p-3 text-sm dark:border-indigo-900/70 dark:bg-slate-900/70 sm:grid-cols-3">
                      <div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Mes sugerido a cobrar
                        </p>
                        <p className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                          {suggestedPaymentPeriod?.label ??
                            "Sin período habilitado"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Meses atrasados
                        </p>
                        <p className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                          {overduePeriods === null
                            ? "Consultando..."
                            : overduePeriods.length === 0
                              ? "Sin morosidad"
                              : overduePeriods.join(", ")}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Saldo a favor disponible
                        </p>
                        <p className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                          {periodHistoryLoaded
                            ? formatCurrency(studentCreditBalance)
                            : "Consultando..."}
                        </p>
                      </div>
                    </div>
                    <button
                      className="mt-4 text-sm font-semibold text-indigo-700 underline decoration-indigo-300 underline-offset-4 hover:text-indigo-900 dark:text-indigo-300 dark:decoration-indigo-700 dark:hover:text-indigo-200"
                      type="button"
                      onClick={changeStudent}
                    >
                      Cambiar alumno
                    </button>
                  </div>
                ) : (
                  <>
                    <label
                      className="text-sm font-medium text-slate-700 dark:text-slate-300"
                      htmlFor="student-search"
                    >
                      Buscar y seleccionar estudiante
                    </label>
                    <div className="relative">
                      <input
                        ref={studentSearchInputRef}
                        id="student-search"
                        className={`${inputClassName} pr-11`}
                        type="search"
                        role="combobox"
                        autoComplete="off"
                        placeholder="Escribe nombre o cédula..."
                        value={search}
                        onFocus={() =>
                          setIsStudentSearchOpen(search.trim().length >= 2)
                        }
                        onChange={(event) => {
                          const nextSearch = event.target.value;
                          const hasSearchTerm = nextSearch.trim().length >= 2;
                          ++studentSearchRequest.current;
                          setSearch(nextSearch);
                          setIsStudentSearchOpen(hasSearchTerm);
                          setActiveStudentIndex(-1);
                          setStudents([]);
                          setStudentsError(
                            supabase
                              ? ""
                              : "Configura las variables de entorno para conectar con Supabase.",
                          );
                          setIsLoadingStudents(hasSearchTerm);
                        }}
                        onKeyDown={handleStudentSearchKeyDown}
                        aria-autocomplete="list"
                        aria-expanded={
                          isStudentSearchOpen && search.trim().length >= 2
                        }
                        aria-controls="student-search-results"
                        aria-activedescendant={
                          activeStudentIndex >= 0
                            ? `student-result-${activeStudentIndex}`
                            : undefined
                        }
                        aria-describedby="student-search-status"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                      >
                        ⌕
                      </span>
                    </div>
                    <p
                      id="student-search-status"
                      className={`mt-2 min-h-5 text-xs ${
                        studentsError ? "text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-slate-400"
                      }`}
                      aria-live="polite"
                    >
                      {search.trim().length < 2
                        ? "Escribe al menos 2 caracteres para buscar por nombre o cédula."
                        : isLoadingStudents
                        ? "Buscando estudiantes..."
                        : studentsError
                          ? studentsError
                          : students.length === 0
                            ? "No encontramos coincidencias. Revisa el nombre o la cédula."
                            : `${students.length} resultado${students.length === 1 ? "" : "s"} encontrado${students.length === 1 ? "" : "s"}.`}
                    </p>

                    {isStudentSearchOpen && search.trim().length >= 2 && (
                      <div
                        id="student-search-results"
                        className="absolute z-20 mt-2 max-h-80 w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-200/70 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/30"
                        role="listbox"
                        aria-label="Resultados de estudiantes"
                        aria-busy={isLoadingStudents}
                      >
                        {isLoadingStudents ? (
                          <div
                            className="flex items-center gap-3 px-3 py-5 text-sm text-slate-500 dark:text-slate-400"
                            role="status"
                          >
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600 dark:border-indigo-900 dark:border-t-indigo-400" />
                            Buscando estudiantes...
                          </div>
                        ) : studentsError ? (
                          <div className="px-3 py-4 text-sm text-rose-700 dark:text-rose-300">
                            <p>{studentsError}</p>
                            <button
                              className="mt-2 font-semibold underline underline-offset-2"
                              type="button"
                              onClick={() =>
                                void searchStudents(search, ++studentSearchRequest.current)
                              }
                            >
                              Intentar de nuevo
                            </button>
                          </div>
                        ) : students.length === 0 ? (
                          <p className="px-3 py-5 text-sm text-slate-500 dark:text-slate-400">
                            No encontramos estudiantes con esos datos.
                          </p>
                        ) : (
                          students.map((student, index) => (
                            <button
                              id={`student-result-${index}`}
                              key={student.id}
                              className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-left transition ${
                                activeStudentIndex === index
                                  ? "bg-indigo-50 dark:bg-indigo-950/50"
                                  : "hover:bg-slate-50 dark:hover:bg-slate-800"
                              }`}
                              type="button"
                              role="option"
                              aria-selected={activeStudentIndex === index}
                              onMouseEnter={() => setActiveStudentIndex(index)}
                              onClick={() => chooseStudent(student)}
                            >
                              <span className="min-w-0">
                                <span className="block truncate font-semibold text-slate-900 dark:text-slate-100">
                                  {student.full_name}
                                </span>
                                <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                                  C.I. {student.cedula_or_id}
                                </span>
                              </span>
                              <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                Neta {formatCurrency(getNetTuition(student))}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div>
                {conceptTotal !== null && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/70">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Valor total del concepto
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                      {formatCurrency(roundMoney(conceptTotal))}
                    </p>
                    {paymentDue !== null && paymentDue !== conceptTotal && (
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                        Saldo actual a cubrir: {formatCurrency(paymentDue)}
                      </p>
                    )}
                  </div>
                )}
                <label
                  className="mt-4 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  htmlFor="payment-amount"
                >
                  Monto recibido
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-400 dark:text-slate-500">
                    $
                  </span>
                  <input
                    id="payment-amount"
                    className={`${inputClassName} pl-8`}
                    type="number"
                    min={canPayWithCredit ? "0" : "0.01"}
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(event) => {
                      setAmount(event.target.value);
                      setErrorMessage("");
                    }}
                    aria-describedby="payment-amount-feedback"
                    required
                  />
                </div>
                <div
                  id="payment-amount-feedback"
                  className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-800/70"
                  aria-live="polite"
                >
                  {isAmountValid && canPayWithCredit ? (
                    <p className="font-semibold text-indigo-800 dark:text-indigo-300">
                      Período cubierto con saldo a favor
                    </p>
                  ) : isAmountValid && pendingBalance > 0 ? (
                    <p className="font-semibold text-amber-800 dark:text-amber-300">
                      Abono parcial — Saldo pendiente:{" "}
                      {formatCurrency(pendingBalance)}
                    </p>
                  ) : isAmountValid && advanceCredit > 0 ? (
                    <p className="font-semibold text-indigo-800 dark:text-indigo-300">
                      Saldo a favor para el siguiente mes:{" "}
                      {formatCurrency(advanceCredit)}
                    </p>
                  ) : isAmountValid && cashChange > 0 ? (
                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                      Cambio a entregar: {formatCurrency(cashChange)}
                    </p>
                  ) : isAmountValid && unsupportedTransferExcess ? (
                    <p className="font-semibold text-rose-700 dark:text-rose-300">
                      El monto de matrícula por transferencia no puede superar
                      el saldo pendiente.
                    </p>
                  ) : isAmountValid && paymentDue !== null ? (
                    <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                      Pago completo
                    </p>
                  ) : (
                    <p className="text-slate-500 dark:text-slate-400">
                      Ingresa el monto recibido para calcular el saldo.
                    </p>
                  )}
                  {canPayWithCredit && (
                    <p className="mt-2 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                      Este período queda cubierto automáticamente con el saldo
                      a favor disponible.
                    </p>
                  )}
                </div>
                {isTuitionPayment && selectedStudent && (
                  <>
                    {periodPaymentStatus === "loading" && (
                      <p className="mt-3 text-sm text-slate-500 dark:text-slate-400" role="status">
                        Consultando pagos registrados de este período...
                      </p>
                    )}
                    {periodPaymentStatus === "error" && (
                      <div className="mt-3 flex items-center justify-between gap-3 text-sm text-rose-700 dark:text-rose-300" role="alert">
                        <span>
                          No se pudo verificar el historial del período.
                        </span>
                        <button
                          className="shrink-0 font-semibold underline underline-offset-2"
                          type="button"
                          onClick={() => {
                            setPeriodPaymentStatus("loading");
                            setPeriodHistoryRefresh((refresh) => refresh + 1);
                          }}
                        >
                          Reintentar
                        </button>
                      </div>
                    )}
                  </>
                )}
                {isTuitionPayment &&
                  selectedStudent &&
                  paymentPeriodOptions.length === 0 && (
                    <p className="mt-3 text-sm text-slate-500 dark:text-slate-400" role="status">
                      No se puede registrar una pensión hasta contar con una
                      fecha de matrícula y un período válido.
                    </p>
                  )}
              </div>

              <div>
                <label
                  className="text-sm font-medium text-slate-700 dark:text-slate-300"
                  htmlFor="concept"
                >
                  Concepto
                </label>
                <select
                  id="concept"
                  className={inputClassName}
                  value={concept}
                  onChange={(event) => {
                    const nextConcept = paymentConcepts.find(
                      (paymentConcept) => paymentConcept === event.target.value,
                    );
                    if (!nextConcept) return;
                    setErrorMessage("");
                    setConcept(nextConcept);
                    setAmount("");
                    setPeriodPaymentStatus(
                      selectedStudent && nextConcept === paymentConcepts[0]
                        ? "loading"
                        : "idle",
                    );
                  }}
                  required
                >
                  {paymentConcepts.map((paymentConcept) => (
                    <option key={paymentConcept} value={paymentConcept}>
                      {paymentConcept}
                    </option>
                  ))}
                </select>
                {isTuitionPayment && (
                  <div className="mt-4">
                    <label
                      className="flex items-center justify-between gap-3 text-sm font-medium text-slate-700 dark:text-slate-300"
                      htmlFor="payment-period"
                    >
                      Período / mes a pagar
                      {selectedPeriodStatusLabel && (
                        <span
                          className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-bold ${
                            selectedPeriodIsOverdue
                              ? "border-red-300 bg-red-100 text-red-900 dark:border-red-800 dark:bg-red-950/70 dark:text-red-200"
                              : selectedPeriodStatusLabel === "Consultando..." ||
                                  selectedPeriodStatusLabel === "No verificado" ||
                                  selectedPeriodIsRegistered
                                  ? "border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-200"
                                : paymentType === "Mes Actual"
                                ? "border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200"
                                : "border-indigo-300 bg-indigo-100 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200"
                          }`}
                          role="status"
                          aria-live="polite"
                        >
                          {selectedPeriodIsOverdue ? "⚠ " : ""}
                          {selectedPeriodStatusLabel}
                        </span>
                      )}
                    </label>
                    <select
                      id="payment-period"
                      className={`${inputClassName} ${
                        selectedPeriodIsOverdue
                          ? "!border-red-400 !bg-red-50 focus:!border-red-500 focus:!ring-red-100 dark:!border-red-800 dark:!bg-red-950/30 dark:focus:!ring-red-950"
                          : paymentType === "Mes Actual"
                            ? "!border-emerald-300 !bg-emerald-50/60 dark:!border-emerald-900 dark:!bg-emerald-950/20"
                              : ""
                      }`}
                      value={paymentPeriod}
                      onChange={(event) =>
                        choosePaymentPeriod(event.target.value)
                      }
                      aria-describedby="payment-period-status"
                    >
                      {paymentPeriodOptions.length === 0 ? (
                        <option value="">
                          {selectedStudent
                            ? selectedStudent.created_at
                              ? "No hay períodos habilitados desde su matrícula hasta el mes actual"
                              : "El estudiante no tiene una fecha de matrícula registrada"
                            : "Selecciona un estudiante"}
                        </option>
                      ) : null}
                      {paymentPeriodOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                          {periodHistoryLoaded
                            ? ` · ${getPeriodOptionStatus(
                                option.value,
                                currentMonth,
                                studentPeriodBalances,
                              )}`
                            : ""}
                        </option>
                      ))}
                    </select>
                    <p
                      id="payment-period-status"
                      className={`mt-2 text-xs ${
                        selectedPeriodIsOverdue
                          ? "font-semibold text-red-800 dark:text-red-300"
                          : periodPaymentStatus === "loading" ||
                              periodPaymentStatus === "error"
                            ? "font-semibold text-amber-800 dark:text-amber-300"
                          : paymentType === "Mes Actual"
                            ? "font-semibold text-emerald-800 dark:text-emerald-300"
                              : "text-slate-500 dark:text-slate-400"
                      }`}
                      aria-live="polite"
                    >
                      {periodPaymentStatus === "loading"
                        ? "Consultando los pagos registrados de este estudiante..."
                        : periodPaymentStatus === "error"
                          ? "No se pudo verificar el historial; reintenta antes de confirmar el cobro."
                        : selectedPeriodBalance !== undefined &&
                            selectedPeriodBalance > 0
                          ? `Saldo pendiente de este período: ${formatCurrency(selectedPeriodBalance)}.`
                        : selectedPeriodBalance !== undefined &&
                            selectedPeriodBalance < 0
                          ? `Saldo a favor disponible: ${formatCurrency(Math.abs(selectedPeriodBalance))}.`
                        : selectedPeriodBalance === 0
                          ? "Este período ya está pagado; puedes registrar un adelanto."
                        : selectedPeriodIsOverdue
                          ? "Este período es anterior al mes vigente y no tiene un pago registrado."
                        : paymentType === "Mes Actual"
                          ? "Cobro del período vigente."
                          : "El período quedará asociado a este pago."}
                    </p>
                  </div>
                )}
              </div>

              <fieldset>
                <legend className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Método de pago
                </legend>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  {(["Efectivo", "Transferencia"] as const).map((method) => (
                    <label
                      key={method}
                      className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition ${
                        paymentMethod === method
                          ? "border-indigo-500 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-100 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-300 dark:ring-indigo-900"
                          : "border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600"
                      }`}
                    >
                      <input
                        className="sr-only"
                        type="radio"
                        name="payment-method"
                        value={method}
                        checked={paymentMethod === method}
                        onChange={() => setPaymentMethod(method)}
                      />
                      {method}
                    </label>
                  ))}
                </div>
              </fieldset>

              <button
                className="flex w-full items-center justify-center rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-md shadow-indigo-200 transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-not-allowed disabled:opacity-60 dark:shadow-indigo-950/40 dark:focus:ring-indigo-900"
                type="submit"
                disabled={
                  isSaving ||
                  !selectedStudent ||
                  !isAmountValid ||
                  (isTuitionPayment &&
                    (!periodHistoryLoaded ||
                      periodPaymentStatus === "loading" ||
                      periodPaymentStatus === "error")) ||
                  !effectiveConcept ||
                  (isTuitionPayment &&
                    !paymentPeriodOptions.some(
                      (option) => option.value === paymentPeriod,
                    )) ||
                  unsupportedTransferExcess
                }
              >
                Revisar y registrar pago
              </button>
            </form>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-5 dark:border-slate-800 sm:px-6">
              <div>
                <h2 className="text-lg font-semibold">Últimos pagos</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Actualización en tiempo real
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  isRealtimeConnected
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {isRealtimeConnected ? "En vivo" : "Conectando"}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table
                aria-busy={isLoading}
                className="w-full min-w-[560px] text-left text-sm"
              >
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-medium sm:px-6">Estudiante</th>
                    <th className="px-5 py-3 font-medium">Concepto</th>
                    <th className="px-5 py-3 text-right font-medium sm:px-6">
                      Monto
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {isLoading ? (
                    <TableSkeleton columns={3} rows={5} />
                  ) : payments.length === 0 ? (
                    <tr>
                      <td
                        className="px-6 py-10 text-center text-slate-500 dark:text-slate-400"
                        colSpan={3}
                      >
                        Aún no hay pagos registrados.
                      </td>
                    </tr>
                  ) : (
                    payments.map((payment) => (
                      <tr key={payment.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                        <td className="px-5 py-4 sm:px-6">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {Array.isArray(payment.students)
                              ? payment.students[0]?.full_name ?? "Estudiante"
                              : payment.students?.full_name ?? "Estudiante"}
                          </p>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {formatDate(payment.created_at)}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <p className="text-slate-700 dark:text-slate-300">{payment.concept}</p>
                          {payment.payment_period && (
                            <span
                              className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                                payment.payment_type === "Atrasado"
                                  ? "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                                  : payment.payment_type === "Adelanto"
                                    ? "bg-indigo-50 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
                                    : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                              }`}
                            >
                              {formatPaymentPeriod(payment.payment_period)}
                              {payment.payment_type
                                ? ` · ${payment.payment_type}`
                                : ""}
                            </span>
                          )}
                          {Number(payment.remaining_balance) > 0 && (
                            <span className="mt-1 block text-xs font-medium text-amber-700 dark:text-amber-300">
                              Saldo pendiente:{" "}
                              {formatCurrency(Number(payment.remaining_balance))}
                            </span>
                          )}
                          {Number(payment.remaining_balance) < 0 && (
                            <span className="mt-1 block text-xs font-medium text-indigo-700 dark:text-indigo-300">
                              Saldo a favor:{" "}
                              {formatCurrency(
                                Math.abs(Number(payment.remaining_balance)),
                              )}
                            </span>
                          )}
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {payment.payment_method}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-right font-semibold text-slate-900 dark:text-slate-100 sm:px-6">
                          {formatCurrency(Number(payment.amount))}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>

      <AnimatePresence>
        {showConfirmation && selectedStudent && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !isSaving) {
                setShowConfirmation(false);
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !isSaving) {
                setShowConfirmation(false);
              }
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
            >
              <section
                aria-labelledby="confirm-payment-title"
                aria-describedby="confirm-payment-description"
                aria-modal="true"
                className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 sm:p-7"
                role="dialog"
              >
                <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-xl text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300">
                  $
                </div>
                <h2
                  id="confirm-payment-title"
                  className="text-xl font-bold text-slate-900 dark:text-slate-100"
                >
                  Confirmar cobro
                </h2>
                <p
                  id="confirm-payment-description"
                  className="mt-3 leading-6 text-slate-600 dark:text-slate-300"
                >
                  ¿Confirmar cobro de{" "}
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {formatCurrency(paymentAmount)}
                  </span>{" "}
                  a{" "}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {selectedStudent.full_name}
                  </span>{" "}
                  por{" "}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {paymentDescription}
                  </span>
                  ?
                </p>
                <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <p>
                    Monto a registrar:{" "}
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatCurrency(estimatedRecordedAmount)}
                    </span>
                  </p>
                  {pendingBalance > 0 && (
                    <p className="mt-1 font-semibold text-amber-700 dark:text-amber-300">
                      Saldo pendiente: {formatCurrency(pendingBalance)}
                    </p>
                  )}
                  {cashChange > 0 && (
                    <p className="mt-1 font-semibold text-slate-700 dark:text-slate-200">
                      Cambio a entregar: {formatCurrency(cashChange)}
                    </p>
                  )}
                  {advanceCredit > 0 && (
                    <p className="mt-1 font-semibold text-indigo-700 dark:text-indigo-300">
                      Saldo a favor para el siguiente mes:{" "}
                      {formatCurrency(advanceCredit)}
                    </p>
                  )}
                  {appliedCreditEstimate > 0 && (
                    <p className="mt-1 font-semibold text-indigo-700 dark:text-indigo-300">
                      Saldo a favor aplicado:{" "}
                      {formatCurrency(appliedCreditEstimate)}
                    </p>
                  )}
                  {pendingBalance === 0 &&
                    cashChange === 0 &&
                    advanceCredit === 0 && (
                      <p className="mt-1 font-semibold text-emerald-700 dark:text-emerald-300">
                        Pago completo
                      </p>
                    )}
                  <p>
                    <span className="mt-2 inline-block">Cédula: </span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {selectedStudent.cedula_or_id}
                    </span>
                  </p>
                  <p className="mt-1">
                    Método:{" "}
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {paymentMethod}
                    </span>
                  </p>
                </div>
                <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <button
                    className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    type="button"
                    onClick={() => setShowConfirmation(false)}
                    disabled={isSaving}
                    autoFocus
                  >
                    Volver a revisar
                  </button>
                  <button
                    className="rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                    type="button"
                    onClick={() => void confirmPayment()}
                    disabled={isSaving}
                    aria-busy={isSaving}
                  >
                    {isSaving
                      ? "Procesando y enviando..."
                      : "Sí, confirmar cobro"}
                  </button>
                </div>
              </section>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
