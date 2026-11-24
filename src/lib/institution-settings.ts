"use client";

import { useSyncExternalStore } from "react";

export const SCHOOL_LEVELS = [
  { key: "inicial", label: "Inicial" },
  { key: "basica", label: "Básica" },
  { key: "bachillerato", label: "Bachillerato" },
] as const;

export const PENSION_MONTHS = [
  { month: 4, label: "Abril" },
  { month: 5, label: "Mayo" },
  { month: 6, label: "Junio" },
  { month: 7, label: "Julio" },
  { month: 8, label: "Agosto" },
  { month: 9, label: "Septiembre" },
  { month: 10, label: "Octubre" },
  { month: 11, label: "Noviembre" },
  { month: 12, label: "Diciembre" },
  { month: 1, label: "Enero" },
  { month: 2, label: "Febrero" },
  { month: 3, label: "Marzo" },
] as const;

export type SchoolLevel = (typeof SCHOOL_LEVELS)[number]["key"];
export type DiscountType = "amount" | "percentage";

export type InstitutionScholarship = {
  name: string;
  discountType: DiscountType;
  defaultValue: number;
};

export type InstitutionSettings = {
  enrollmentFees: Record<SchoolLevel, number | null>;
  pensionFees: Record<SchoolLevel, number | null>;
  academicYear: string;
  activePensionMonths: number[];
  currentPensionPeriod: string;
  scholarships: InstitutionScholarship[];
};

const STORAGE_KEY = "educontrol-institution-settings";
const CHANGE_EVENT = "educontrol:institution-settings-changed";
const SIMULATED_MONTH_STORAGE_KEY = "educontrol-simulated-current-month";
const MONTH_CHANGE_EVENT = "educontrol:current-month-changed";
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const DEFAULT_SCHOLARSHIPS: InstitutionScholarship[] = [
  { name: "Ninguna", discountType: "amount", defaultValue: 0 },
  { name: "Beca Académica", discountType: "percentage", defaultValue: 0 },
  { name: "Beca Femenina", discountType: "amount", defaultValue: 0 },
  { name: "Beca Shirley", discountType: "amount", defaultValue: 0 },
  { name: "Excelencia Académica", discountType: "amount", defaultValue: 0 },
  { name: "Descuento Hermanos", discountType: "amount", defaultValue: 0 },
  { name: "Descuento por Hermanos", discountType: "amount", defaultValue: 0 },
  { name: "Beca Completa", discountType: "percentage", defaultValue: 100 },
];

const DEFAULT_SETTINGS: InstitutionSettings = {
  enrollmentFees: {
    inicial: null,
    basica: null,
    bachillerato: null,
  },
  pensionFees: {
    inicial: null,
    basica: null,
    bachillerato: null,
  },
  academicYear: "2026 - 2027",
  activePensionMonths: PENSION_MONTHS.map(({ month }) => month),
  currentPensionPeriod: "",
  scholarships: DEFAULT_SCHOLARSHIPS,
};

let cachedSerialized: string | null | undefined;
let cachedSettings = DEFAULT_SETTINGS;
const listeners = new Set<() => void>();

function parseSettings(serialized: string | null): InstitutionSettings {
  if (!serialized) return DEFAULT_SETTINGS;

  const parsed: unknown = JSON.parse(serialized);
  if (!parsed || typeof parsed !== "object") {
    throw new Error("La configuración institucional guardada no es válida.");
  }

  const value = parsed as Partial<InstitutionSettings>;
  const parseFees = (
    fees: Partial<Record<SchoolLevel, number | null>> | undefined,
  ) =>
    Object.fromEntries(
      SCHOOL_LEVELS.map(({ key }) => {
        const amount = fees?.[key] ?? null;
        if (
          amount !== null &&
          (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0)
        ) {
          throw new Error("Hay una tarifa guardada que no es válida.");
        }
        return [key, amount];
      }),
    ) as Record<SchoolLevel, number | null>;

  if (
    typeof value.academicYear !== "string" ||
    !/^\d{4}\s*[-–]\s*\d{4}$/.test(value.academicYear.trim())
  ) {
    throw new Error("El año lectivo guardado no es válido.");
  }

  const activePensionMonths =
    value.activePensionMonths ?? DEFAULT_SETTINGS.activePensionMonths;
  if (
    !Array.isArray(activePensionMonths) ||
    activePensionMonths.some(
      (month) => !Number.isInteger(month) || month < 1 || month > 12,
    )
  ) {
    throw new Error("La lista de meses de pensión guardada no es válida.");
  }

  const currentPensionPeriod =
    value.currentPensionPeriod ??
    getDefaultCurrentPensionPeriod(value.academicYear.trim());
  if (
    typeof currentPensionPeriod !== "string" ||
    (currentPensionPeriod !== "" &&
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(currentPensionPeriod))
  ) {
    throw new Error("El período vigente guardado no es válido.");
  }
  const normalizedCurrentPeriod = getDefaultCurrentPensionPeriod(
    value.academicYear.trim(),
    activePensionMonths,
  );
  const scholarships = value.scholarships ?? DEFAULT_SCHOLARSHIPS;
  if (
    !Array.isArray(scholarships) ||
    scholarships.some(
      (scholarship) =>
        !scholarship ||
        typeof scholarship.name !== "string" ||
        !scholarship.name.trim() ||
        (scholarship.discountType !== "amount" &&
          scholarship.discountType !== "percentage") ||
        typeof scholarship.defaultValue !== "number" ||
        !Number.isFinite(scholarship.defaultValue) ||
        scholarship.defaultValue < 0 ||
        (scholarship.discountType === "percentage" &&
          scholarship.defaultValue > 100),
    )
  ) {
    throw new Error("La configuración de becas y descuentos no es válida.");
  }
  const normalizedScholarships = scholarships.map((scholarship) => ({
    ...scholarship,
    name: scholarship.name.trim(),
  }));
  if (
    !normalizedScholarships.some(
      (scholarship) =>
        scholarship.name.toLocaleLowerCase("es") === "ninguna",
    )
  ) {
    normalizedScholarships.unshift({
      name: "Ninguna",
      discountType: "amount",
      defaultValue: 0,
    });
  }

  return {
    enrollmentFees: parseFees(value.enrollmentFees),
    pensionFees: parseFees(value.pensionFees),
    academicYear: value.academicYear.trim(),
    activePensionMonths: [...new Set(activePensionMonths)],
    currentPensionPeriod: normalizedCurrentPeriod,
    scholarships: normalizedScholarships,
  };
}

export function getSimulatedCurrentMonthSnapshot() {
  if (process.env.NODE_ENV === "development" && typeof window !== "undefined") {
    const simulatedMonth = window.localStorage.getItem(
      SIMULATED_MONTH_STORAGE_KEY,
    );
    if (simulatedMonth && MONTH_PATTERN.test(simulatedMonth)) {
      return simulatedMonth;
    }
  }

  return null;
}

export function getCurrentMonthSnapshot() {
  const simulatedMonth = getSimulatedCurrentMonthSnapshot();
  if (simulatedMonth) return simulatedMonth;

  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
}

export function subscribeToMonthChanges(onChange: () => void) {
  function handleStorageChange(event: StorageEvent) {
    if (event.key === SIMULATED_MONTH_STORAGE_KEY || event.key === null) {
      onChange();
    }
  }

  let timeoutId: number;
  function scheduleNextMonthChange() {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    timeoutId = window.setTimeout(() => {
      onChange();
      scheduleNextMonthChange();
    }, nextMonth.getTime() - now.getTime());
  }

  window.addEventListener(MONTH_CHANGE_EVENT, onChange);
  window.addEventListener("storage", handleStorageChange);
  scheduleNextMonthChange();

  return () => {
    window.clearTimeout(timeoutId);
    window.removeEventListener(MONTH_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", handleStorageChange);
  };
}

export function setSimulatedCurrentMonth(month: string | null) {
  if (process.env.NODE_ENV !== "development") {
    throw new Error("La fecha simulada solo está disponible en desarrollo.");
  }

  if (month !== null && !MONTH_PATTERN.test(month)) {
    throw new Error("El mes simulado debe tener el formato YYYY-MM.");
  }

  if (month === null) {
    window.localStorage.removeItem(SIMULATED_MONTH_STORAGE_KEY);
  } else {
    window.localStorage.setItem(SIMULATED_MONTH_STORAGE_KEY, month);
  }
  window.dispatchEvent(new Event(MONTH_CHANGE_EVENT));
}

export function useCurrentMonthSnapshot() {
  return useSyncExternalStore(
    subscribeToMonthChanges,
    getCurrentMonthSnapshot,
    () => "",
  );
}

export function getAcademicYearPeriods(academicYear: string) {
  const match = academicYear.match(/^(\d{4})\s*[-–]\s*(\d{4})$/);
  if (!match) return [];

  const startYear = Number(match[1]);
  return PENSION_MONTHS.map(({ month, label }) => {
    const year = month >= 4 ? startYear : startYear + 1;
    return {
      month,
      label,
      value: `${year}-${String(month).padStart(2, "0")}`,
    };
  });
}

export function getDefaultCurrentPensionPeriod(
  academicYear: string,
  activeMonths?: number[],
  currentMonth = getCurrentMonthSnapshot(),
) {
  const periods = getAcademicYearPeriods(academicYear).filter(
    (period) => !activeMonths || activeMonths.includes(period.month),
  );

  return periods.some((period) => period.value === currentMonth)
    ? currentMonth
    : periods[0]?.value ?? "";
}

function getSnapshot() {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;

  const serialized = window.localStorage.getItem(STORAGE_KEY);
  if (serialized !== cachedSerialized) {
    cachedSerialized = serialized;
    cachedSettings = parseSettings(serialized);
  }
  return cachedSettings;
}

function getServerSnapshot() {
  return DEFAULT_SETTINGS;
}

function notifyListeners() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  function handleStorageChange(event: StorageEvent) {
    if (event.key === STORAGE_KEY || event.key === null) {
      cachedSerialized = undefined;
      notifyListeners();
    }
  }

  window.addEventListener("storage", handleStorageChange);
  window.addEventListener(CHANGE_EVENT, listener);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorageChange);
    window.removeEventListener(CHANGE_EVENT, listener);
  };
}

export function useInstitutionSettings() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function saveInstitutionSettings(settings: InstitutionSettings) {
  const serialized = JSON.stringify(settings);
  window.localStorage.setItem(STORAGE_KEY, serialized);
  cachedSerialized = serialized;
  cachedSettings = settings;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function getSchoolLevel(gradeLevel: string | null): SchoolLevel | null {
  const normalized = gradeLevel
    ?.normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

  if (!normalized) return null;
  if (normalized.startsWith("inicial")) return "inicial";
  if (normalized.includes("bachillerato")) return "bachillerato";
  if (normalized.includes("basica")) return "basica";
  return null;
}
