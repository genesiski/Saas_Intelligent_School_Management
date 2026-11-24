"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { getActiveSchoolId } from "@/lib/school-context";
import { setStudentPortalPin } from "@/app/padres/actions";
import TableSkeleton from "@/components/TableSkeleton";
import {
  type DiscountType,
  type SchoolLevel,
  getSchoolLevel,
  useInstitutionSettings,
} from "@/lib/institution-settings";

type Student = {
  id: string;
  full_name: string | null;
  cedula_or_id: string | null;
  grade_level: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  monthly_fee: number | null;
  discount_amount: number | null;
  scholarship_name: string | null;
};

const STUDENTS_PER_PAGE = 6;
const gradeLevels = [
  "Inicial 1",
  "Inicial 2",
  "1ro de Básica",
  "2do de Básica",
  "3ro de Básica",
  "4to de Básica",
  "5to de Básica",
  "6to de Básica",
  "7mo de Básica",
  "8vo de Básica",
  "9no de Básica",
  "10mo de Básica",
  "1ro de Bachillerato",
  "2do de Bachillerato",
  "3ro de Bachillerato",
];
const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inputClassName =
  "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500 dark:focus:ring-indigo-950 dark:disabled:bg-slate-800";

function formatCurrency(value: number) {
  return currency.format(value);
}

function getConfiguredPensionFee(
  gradeLevel: string,
  pensionFees: Record<SchoolLevel, number | null>,
) {
  const schoolLevel = getSchoolLevel(gradeLevel);
  return schoolLevel ? pensionFees[schoolLevel] : null;
}

function formatAcademicYear(academicYear: string) {
  const match = academicYear.match(/^(\d{4})\s*[-–]\s*(\d{4})$/);
  return match ? `${match[1]} - ${match[2]}` : academicYear.trim();
}

function getNetTuition(monthlyFee: number, discount: number) {
  return Math.max(
    0,
    Math.round((monthlyFee - discount + Number.EPSILON) * 100) / 100,
  );
}

function getDiscountAmount(
  monthlyFee: number,
  discountValue: number,
  discountType: DiscountType,
) {
  const amount =
    discountType === "percentage"
      ? (monthlyFee * discountValue) / 100
      : discountValue;

  return Math.min(monthlyFee, Math.max(0, amount));
}

function validateEcuadorianId(value: string) {
  const identifier = value.trim().toUpperCase();
  if (!identifier) return "Ingresa la cédula o el pasaporte.";
  if (!/^[A-Z0-9]+$/.test(identifier)) {
    return "Usa solo dígitos para la cédula o letras y dígitos para el pasaporte.";
  }

  if (/^\d+$/.test(identifier)) {
    if (identifier.length !== 10) {
      return "La cédula ecuatoriana debe tener 10 dígitos.";
    }
    return "";
  }

  if (
    identifier.length < 6 ||
    identifier.length > 20 ||
    !/[A-Z]/.test(identifier) ||
    !/\d/.test(identifier)
  ) {
    return "El pasaporte debe tener entre 6 y 20 caracteres e incluir letras y números.";
  }

  return "";
}

function validateEcuadorianMobile(value: string) {
  if (!value) return "Ingresa el celular del representante.";
  if (!/^\d+$/.test(value)) return "El celular solo debe contener números.";
  if (!/^09\d{8}$/.test(value)) {
    return "Ingresa un celular ecuatoriano válido: 10 dígitos e inicia con 09.";
  }
  return "";
}

function validatePersonName(value: string) {
  const name = value.trim();
  if (!name) return "Este campo es obligatorio.";
  return /^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u.test(name)
    ? ""
    : "Usa solo letras, espacios, apóstrofes o guiones.";
}

export default function EstudiantesPage() {
  const institutionSettings = useInstitutionSettings();
  const [students, setStudents] = useState<Student[]>([]);
  const [isLoading, setIsLoading] = useState(Boolean(supabase));
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState(
    supabase
      ? ""
      : "Configura NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY para conectar Supabase.",
  );
  const [successMessage, setSuccessMessage] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [selectedGradeLevel, setSelectedGradeLevel] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [fullName, setFullName] = useState("");
  const [cedulaOrId, setCedulaOrId] = useState("");
  const [gradeLevel, setGradeLevel] = useState(gradeLevels[0]);
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [portalPin, setPortalPin] = useState("");
  const [idInputError, setIdInputError] = useState("");
  const [phoneInputError, setPhoneInputError] = useState("");
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [monthlyFeeOverride, setMonthlyFeeOverride] = useState<string | null>(
    null,
  );
  const [scholarshipName, setScholarshipName] = useState("Ninguna");
  const [customScholarshipName, setCustomScholarshipName] = useState("");
  const configuredMonthlyFee = getConfiguredPensionFee(
    gradeLevel,
    institutionSettings.pensionFees,
  );
  const monthlyFee =
    monthlyFeeOverride ??
    (configuredMonthlyFee !== null
      ? configuredMonthlyFee.toFixed(2)
      : "60.00");

  const loadStudents = useCallback(async () => {
    if (!supabase) {
      setIsLoading(false);
      return;
    }

    try {
      const schoolId = await getActiveSchoolId();
      const { data, error } = await supabase
        .from("students")
        .select(
          "id, full_name, cedula_or_id, grade_level, guardian_name, guardian_phone, monthly_fee, discount_amount, scholarship_name",
        )
        .eq("school_id", schoolId)
        .order("full_name", { ascending: true });

      if (error) {
        setErrorMessage(`No se pudo cargar la lista de estudiantes: ${error.message}`);
        setIsLoading(false);
        return;
      }

      setStudents(data ?? []);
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
    if (!supabase) return;
    const client = supabase;

    let active = true;
    let channel: ReturnType<typeof client.channel> | null = null;

    async function initialize() {
      setIsLoading(true);
      try {
        const schoolId = await getActiveSchoolId();
        if (!active) return;

        const { data, error } = await client
          .from("students")
          .select(
            "id, full_name, cedula_or_id, grade_level, guardian_name, guardian_phone, monthly_fee, discount_amount, scholarship_name",
          )
          .eq("school_id", schoolId)
          .order("full_name", { ascending: true });

        if (!active) return;

        if (error) {
          setErrorMessage(
            `No se pudo cargar la lista de estudiantes: ${error.message}`,
          );
        } else {
          setStudents(data ?? []);
        }

        channel = client
          .channel("estudiantes-list")
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "students",
              filter: `school_id=eq.${schoolId}`,
            },
            () => {
              void loadStudents();
            },
          )
          .subscribe((status) => {
            if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
              setErrorMessage(
                "No se pudo conectar la actualización en tiempo real de estudiantes.",
              );
            }
          });
      } catch (error) {
        if (active) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "No se pudo validar el colegio del usuario.",
          );
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void initialize();

    return () => {
      active = false;
      if (channel) void client.removeChannel(channel);
    };
  }, [loadStudents]);

  const parsedMonthlyFee = Number(monthlyFee) || 0;
  const selectedScholarship = institutionSettings.scholarships.find(
    (scholarship) => scholarship.name === scholarshipName,
  );
  const discountType = selectedScholarship?.discountType ?? "amount";
  const configuredDiscountValue = selectedScholarship?.defaultValue ?? 0;
  const actualDiscount = getDiscountAmount(
    parsedMonthlyFee,
    configuredDiscountValue,
    discountType,
  );
  const netTuition = getNetTuition(parsedMonthlyFee, actualDiscount);
  const effectiveScholarshipName =
    scholarshipName === "Otra"
      ? customScholarshipName.trim()
      : scholarshipName;
  const sortedStudents = useMemo(
    () =>
      [...students].sort((a, b) =>
        (a.full_name ?? "").localeCompare(b.full_name ?? ""),
      ),
    [students],
  );
  const normalizedSearch = studentSearch.trim().toLowerCase();
  const filteredStudents = useMemo(
    () =>
      sortedStudents.filter((student) => {
        const matchesSearch =
          !normalizedSearch ||
          (student.full_name ?? "").toLowerCase().includes(normalizedSearch) ||
          (student.cedula_or_id ?? "").toLowerCase().includes(normalizedSearch);
        const matchesGrade =
          !selectedGradeLevel || student.grade_level === selectedGradeLevel;

        return matchesSearch && matchesGrade;
      }),
    [normalizedSearch, selectedGradeLevel, sortedStudents],
  );
  const totalPages = Math.max(
    1,
    Math.ceil(filteredStudents.length / STUDENTS_PER_PAGE),
  );
  const activePage = Math.min(currentPage, totalPages);
  const pageStudents = filteredStudents.slice(
    (activePage - 1) * STUDENTS_PER_PAGE,
    activePage * STUDENTS_PER_PAGE,
  );

  const fullNameError = fullName ? validatePersonName(fullName) : "";
  const guardianNameError = guardianName
    ? validatePersonName(guardianName)
    : "";
  const cedulaError = cedulaOrId ? validateEcuadorianId(cedulaOrId) : "";
  const guardianPhoneError = guardianPhone
    ? validateEcuadorianMobile(guardianPhone)
    : "";

  function resetForm() {
    setEditingStudentId(null);
    setFullName("");
    setCedulaOrId("");
    setGuardianName("");
    setGuardianPhone("");
    setPortalPin("");
    setIdInputError("");
    setPhoneInputError("");
    setGradeLevel(gradeLevels[0]);
    setMonthlyFeeOverride(null);
    setScholarshipName("Ninguna");
    setCustomScholarshipName("");
  }

  function startEditing(student: Student) {
    setErrorMessage("");
    setSuccessMessage("");
    setEditingStudentId(student.id);
    setFullName(student.full_name ?? "");
    setCedulaOrId(student.cedula_or_id ?? "");
    setGradeLevel(student.grade_level ?? "");
    setGuardianName(student.guardian_name ?? "");
    setGuardianPhone(student.guardian_phone ?? "");
    setPortalPin("");
    setIdInputError("");
    setPhoneInputError("");
    const savedMonthlyFee =
      student.monthly_fee === null ? Number.NaN : Number(student.monthly_fee);
    setMonthlyFeeOverride(
      Number.isFinite(savedMonthlyFee) ? String(savedMonthlyFee) : "60.00",
    );
    const savedScholarshipName = student.scholarship_name ?? "Ninguna";
    const scholarshipNames = institutionSettings.scholarships.map(
      (scholarship) => scholarship.name,
    );
    setScholarshipName(
      scholarshipNames.includes(savedScholarshipName)
        ? savedScholarshipName
        : "Otra",
    );
    setCustomScholarshipName(
      scholarshipNames.includes(savedScholarshipName)
        ? ""
        : savedScholarshipName,
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!supabase) {
      setErrorMessage(
        "Configura las variables de entorno de Supabase antes de matricular estudiantes.",
      );
      return;
    }

    if (
      validatePersonName(fullName) ||
      validatePersonName(guardianName) ||
      validateEcuadorianId(cedulaOrId) ||
      validateEcuadorianMobile(guardianPhone) ||
      (!editingStudentId && !/^\d{4}$/.test(portalPin)) ||
      (portalPin !== "" &&
        (!/^\d{4}$/.test(portalPin) || /^(\d)\1{3}$/.test(portalPin))) ||
      idInputError ||
      phoneInputError ||
      !gradeLevels.includes(gradeLevel) ||
      !effectiveScholarshipName ||
      parsedMonthlyFee <= 0 ||
      !Number.isFinite(parsedMonthlyFee)
    ) {
      setErrorMessage(
        "Revisa los campos marcados. Verifica los datos personales, curso, beca y valores de pensión.",
      );
      return;
    }

    setIsSaving(true);

    try {
      const schoolId = await getActiveSchoolId();
      const studentPayload = {
        full_name: fullName.trim().replace(/\s+/g, " "),
        cedula_or_id: cedulaOrId.trim().toUpperCase(),
        grade_level: gradeLevel,
        guardian_name: guardianName.trim().replace(/\s+/g, " "),
        guardian_phone: guardianPhone,
        monthly_fee: Math.round(parsedMonthlyFee * 100) / 100,
        discount_amount: Math.round(actualDiscount * 100) / 100,
        scholarship_name: effectiveScholarshipName,
      };

      const studentQuery = editingStudentId
        ? supabase
            .from("students")
            .update(studentPayload)
            .eq("id", editingStudentId)
            .eq("school_id", schoolId)
        : supabase
            .from("students")
            .insert({ ...studentPayload, school_id: schoolId });
      const { data: student, error: studentError } = await studentQuery
        .select(
          "id, full_name, cedula_or_id, grade_level, guardian_name, guardian_phone, monthly_fee, discount_amount, scholarship_name",
        )
        .single();

      if (studentError) {
        setErrorMessage(
          `No se pudo ${editingStudentId ? "actualizar" : "matricular"} al estudiante: ${studentError.message}`,
        );
        return;
      }

      setStudents((current) =>
        current.some((existing) => existing.id === student.id)
          ? current.map((existing) =>
              existing.id === student.id ? student : existing,
            )
          : [...current, student],
      );
      let pinUpdateError = "";
      if (portalPin) {
        const pinResult = await setStudentPortalPin(student.id, portalPin);
        if ("error" in pinResult) {
          pinUpdateError = pinResult.error ?? "Error desconocido.";
        }
      }
      if (pinUpdateError) {
        setErrorMessage(
          `Los datos del estudiante se guardaron, pero no se pudo habilitar el acceso al portal: ${pinUpdateError}`,
        );
      } else {
        setSuccessMessage(
        editingStudentId
            ? "Datos del estudiante actualizados correctamente."
            : "Estudiante matriculado correctamente.",
        );
      }
      resetForm();
    } catch (error) {
      setErrorMessage(
        `No se pudo completar la matrícula: ${
          error instanceof Error ? error.message : "Error inesperado."
        }`,
      );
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
              +
            </div>
            <div>
              <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
                Administración académica
              </p>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Matriculación de estudiantes
              </h1>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            Ciclo lectivo · {formatAcademicYear(institutionSettings.academicYear)}
          </div>
        </header>

        {(errorMessage || successMessage) && (
          <div
            className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
              errorMessage
                ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300"
                : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300"
            }`}
            role={errorMessage ? "alert" : "status"}
          >
            {errorMessage || successMessage}
          </div>
        )}

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 sm:p-7">
            <div className="mb-6">
              <h2 className="text-lg font-semibold">
                {editingStudentId ? "Editar estudiante" : "Nueva matrícula"}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {editingStudentId
                  ? "Actualiza sus datos sin crear una matrícula duplicada."
                  : "Registra los datos del estudiante y define su pensión."}
              </p>
            </div>

            <form className="space-y-6" onSubmit={handleSubmit}>
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Datos del estudiante y representante
                </h3>
                <div>
                  <label
                    className="text-sm font-medium text-slate-700 dark:text-slate-300"
                    htmlFor="full-name"
                  >
                    Nombre completo del estudiante
                  </label>
                  <input
                    id="full-name"
                    className={inputClassName}
                    type="text"
                    autoComplete="name"
                    maxLength={150}
                    placeholder="Ej. María Fernanda López"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    aria-invalid={Boolean(fullNameError)}
                    required
                  />
                  {fullNameError && (
                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400" role="alert">
                      {fullNameError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    className="text-sm font-medium text-slate-700 dark:text-slate-300"
                    htmlFor="grade-level"
                  >
                    Curso / nivel académico
                  </label>
                  <select
                    id="grade-level"
                    className={inputClassName}
                    value={gradeLevel}
                    onChange={(event) => {
                      setGradeLevel(event.target.value);
                      setMonthlyFeeOverride(null);
                    }}
                    required
                  >
                    <option value="">Selecciona un curso</option>
                    {gradeLevel && !gradeLevels.includes(gradeLevel) && (
                      <option value={gradeLevel}>{gradeLevel}</option>
                    )}
                    {gradeLevels.map((grade) => (
                      <option key={grade} value={grade}>
                        {grade}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    className="text-sm font-medium text-slate-700 dark:text-slate-300"
                    htmlFor="guardian-name"
                  >
                    Nombre del representante
                  </label>
                  <input
                    id="guardian-name"
                    className={inputClassName}
                    type="text"
                    autoComplete="name"
                    maxLength={150}
                    placeholder="Ej. Carlos López"
                    value={guardianName}
                    onChange={(event) => setGuardianName(event.target.value)}
                    aria-invalid={Boolean(guardianNameError)}
                    required
                  />
                  {guardianNameError && (
                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400" role="alert">
                      {guardianNameError}
                    </p>
                  )}
                </div>

                <div>
                    <label
                      className="text-sm font-medium text-slate-700 dark:text-slate-300"
                      htmlFor="cedula"
                    >
                      Cédula o pasaporte
                    </label>
                    <input
                      id="cedula"
                      className={inputClassName}
                      type="text"
                      autoComplete="off"
                      maxLength={20}
                      placeholder="Cédula de 10 dígitos o pasaporte"
                      value={cedulaOrId}
                      onChange={(event) => {
                        const rawValue = event.target.value.toUpperCase();
                        const cleanValue = rawValue.replace(/[^A-Z0-9]/g, "");
                        setCedulaOrId(cleanValue);
                        setIdInputError(
                          rawValue === cleanValue
                            ? ""
                            : "Se eliminaron caracteres no permitidos. No uses espacios ni símbolos.",
                        );
                      }}
                      aria-invalid={Boolean(cedulaError || idInputError)}
                      aria-describedby="cedula-error"
                      required
                    />
                    {(idInputError || cedulaError) && (
                      <p
                        id="cedula-error"
                        className="mt-1.5 text-xs text-rose-600 dark:text-rose-400"
                        role="alert"
                      >
                        {idInputError || cedulaError}
                      </p>
                    )}
                </div>
                <div>
                  <label
                    className="text-sm font-medium text-slate-700 dark:text-slate-300"
                      htmlFor="guardian-phone"
                    >
                      Celular del representante
                    </label>
                    <input
                      id="guardian-phone"
                      className={inputClassName}
                      type="text"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={10}
                      placeholder="09XXXXXXXX"
                      value={guardianPhone}
                      onChange={(event) => {
                        const rawValue = event.target.value;
                        const cleanValue = rawValue.replace(/\D/g, "").slice(0, 10);
                        setGuardianPhone(cleanValue);
                        setPhoneInputError(
                          rawValue === cleanValue
                            ? ""
                            : "El celular solo acepta números; se quitaron los caracteres inválidos.",
                        );
                      }}
                      aria-invalid={Boolean(guardianPhoneError || phoneInputError)}
                      aria-describedby="guardian-phone-error"
                      required
                    />
                    {(phoneInputError || guardianPhoneError) && (
                      <p
                        id="guardian-phone-error"
                        className="mt-1.5 text-xs text-rose-600 dark:text-rose-400"
                        role="alert"
                      >
                        {phoneInputError || guardianPhoneError}
                      </p>
                    )}
                  </div>
              </div>

              <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Acceso al Portal de Padres
                  </h3>
                  <div className="mt-4 max-w-sm">
                    <label
                      className="text-sm font-medium text-slate-700 dark:text-slate-300"
                      htmlFor="student-portal-pin"
                    >
                      {editingStudentId ? "PIN nuevo (opcional)" : "PIN de 4 dígitos"}
                    </label>
                    <input
                      id="student-portal-pin"
                      className={inputClassName}
                      type="password"
                      inputMode="numeric"
                      autoComplete="new-password"
                      pattern="[0-9]{4}"
                      maxLength={4}
                      placeholder={
                        editingStudentId
                          ? "Déjalo vacío para conservar el actual"
                          : "Crea un PIN para el representante"
                      }
                      value={portalPin}
                      onChange={(event) =>
                        setPortalPin(event.target.value.replace(/\D/g, "").slice(0, 4))
                      }
                      required={!editingStudentId}
                    />
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      El PIN se guarda como hash. Entrégalo al representante por un
                      canal privado.
                    </p>
                  </div>
              </div>

              <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Pensión y beca
                </h3>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      className="text-sm font-medium text-slate-700 dark:text-slate-300"
                      htmlFor="monthly-fee"
                    >
                      Mensualidad base
                    </label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-400 dark:text-slate-500">
                        $
                      </span>
                      <input
                        id="monthly-fee"
                        className={`${inputClassName} pl-8`}
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={monthlyFee}
                        onChange={(event) =>
                          setMonthlyFeeOverride(event.target.value)
                        }
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      className="text-sm font-medium text-slate-700 dark:text-slate-300"
                      htmlFor="scholarship-name"
                    >
                      Tipo / nombre de la beca
                    </label>
                    <select
                      id="scholarship-name"
                      className={inputClassName}
                      value={scholarshipName}
                      onChange={(event) =>
                        setScholarshipName(event.target.value)
                      }
                      required
                    >
                      {institutionSettings.scholarships.map((scholarship) => (
                        <option key={scholarship.name} value={scholarship.name}>
                          {scholarship.name}
                        </option>
                      ))}
                      <option value="Otra">Otra beca</option>
                    </select>
                    {scholarshipName === "Otra" && (
                      <input
                        className={inputClassName}
                        type="text"
                        maxLength={100}
                        placeholder="Escribe el nombre de la beca"
                        value={customScholarshipName}
                        onChange={(event) =>
                          setCustomScholarshipName(event.target.value)
                        }
                        aria-label="Nombre de otra beca"
                        required
                      />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Monto o % de descuento
                    </p>
                    <div
                      className="mt-2 inline-flex min-h-11 items-center rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-semibold text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200"
                      role="status"
                      aria-live="polite"
                    >
                      {selectedScholarship
                        ? discountType === "percentage"
                          ? `${configuredDiscountValue}% de descuento`
                          : `${formatCurrency(configuredDiscountValue)} de descuento`
                        : "Sin regla de descuento configurada"}
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 rounded-xl bg-indigo-50 p-4 dark:bg-indigo-950/50 sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-indigo-700 dark:text-indigo-300">Pensión base</p>
                    <p className="mt-1 font-semibold text-indigo-950 dark:text-indigo-100">
                      {formatCurrency(parsedMonthlyFee)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-indigo-700 dark:text-indigo-300">
                      Descuento aplicado
                    </p>
                    <p className="mt-1 font-semibold text-indigo-950 dark:text-indigo-100">
                      −{formatCurrency(actualDiscount)}
                      {discountType === "percentage" &&
                        ` (${configuredDiscountValue}%)`}
                    </p>
                  </div>
                  <div className="sm:border-l sm:border-indigo-200 sm:pl-3 dark:sm:border-indigo-800">
                    <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
                      Pensión final neta
                    </p>
                    <p className="mt-1 text-lg font-bold text-indigo-950 dark:text-indigo-100">
                      {formatCurrency(netTuition)}
                    </p>
                  </div>
                </div>
              </div>

              <button
                className="flex w-full items-center justify-center rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-md shadow-indigo-200 transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-not-allowed disabled:opacity-60 dark:shadow-indigo-950/40 dark:focus:ring-indigo-900"
                type="submit"
                disabled={
                  isSaving ||
                  Boolean(fullNameError) ||
                  Boolean(guardianNameError) ||
                  Boolean(cedulaError) ||
                  Boolean(guardianPhoneError) ||
                  Boolean(idInputError) ||
                  Boolean(phoneInputError) ||
                  parsedMonthlyFee <= 0 ||
                  !Number.isFinite(parsedMonthlyFee) ||
                  !effectiveScholarshipName
                }
              >
                {isSaving
                  ? editingStudentId
                    ? "Actualizando estudiante..."
                    : "Guardando matrícula..."
                  : editingStudentId
                    ? "Actualizar Estudiante"
                    : "Matricular estudiante"}
              </button>
              {editingStudentId && (
                <button
                  className="w-full rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  type="button"
                  onClick={resetForm}
                  disabled={isSaving}
                >
                  Cancelar edición
                </button>
              )}
            </form>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-5 dark:border-slate-800 sm:px-6">
              <div>
                <h2 className="text-lg font-semibold">Estudiantes matriculados</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {normalizedSearch
                    ? `${filteredStudents.length} de ${students.length} estudiantes`
                    : `${students.length} estudiante${students.length === 1 ? "" : "s"} registrado${students.length === 1 ? "" : "s"}`}
                </p>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                En tiempo real
              </span>
            </div>

            <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:px-6">
              <div className="relative w-full sm:max-w-md sm:flex-1">
                <label className="sr-only" htmlFor="students-search">
                  Buscar por nombre o cédula
                </label>
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  viewBox="0 0 24 24"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-4-4" />
                </svg>
                <input
                  id="students-search"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500 dark:focus:ring-indigo-950"
                  type="search"
                  placeholder="Buscar por nombre o cédula..."
                  value={studentSearch}
                  onChange={(event) => {
                    setStudentSearch(event.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>
              <label className="sr-only" htmlFor="students-grade-filter">
                Filtrar por curso
              </label>
              <select
                id="students-grade-filter"
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-indigo-500 dark:focus:ring-indigo-950 sm:w-auto sm:min-w-52"
                value={selectedGradeLevel}
                onChange={(event) => {
                  setSelectedGradeLevel(event.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="">Todos los cursos</option>
                {gradeLevels.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table
                aria-busy={isLoading}
                className="w-full min-w-[900px] text-left text-sm"
              >
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-medium sm:px-6">Estudiante</th>
                    <th className="px-4 py-3 font-medium">Curso</th>
                    <th className="px-4 py-3 font-medium">Pensión base</th>
                    <th className="px-4 py-3 font-medium">Beca / descuento</th>
                    <th className="px-4 py-3 font-medium">Pensión neta</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {isLoading ? (
                    <TableSkeleton columns={6} rows={STUDENTS_PER_PAGE} />
                  ) : students.length === 0 ? (
                    <tr>
                      <td
                        className="px-6 py-10 text-center text-slate-500 dark:text-slate-400"
                        colSpan={6}
                      >
                        Aún no hay estudiantes matriculados.
                      </td>
                    </tr>
                  ) : filteredStudents.length === 0 ? (
                    <tr>
                      <td
                        className="px-6 py-10 text-center text-slate-500 dark:text-slate-400"
                        colSpan={6}
                      >
                        No se encontraron estudiantes con ese nombre o cédula.
                      </td>
                    </tr>
                  ) : (
                    pageStudents.map((student) => {
                      const base = Number(student.monthly_fee) || 0;
                      const discount = Number(student.discount_amount) || 0;
                      const net = getNetTuition(base, discount);

                      return (
                        <tr
                          key={student.id}
                          className="align-top hover:bg-slate-50/70 dark:hover:bg-slate-800/50"
                        >
                          <td className="px-5 py-4 sm:px-6">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {student.full_name}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              C.I. {student.cedula_or_id}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              Representante: {student.guardian_name}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              Cel. {student.guardian_phone}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 text-slate-700 dark:text-slate-300">
                            {student.grade_level || "Sin curso"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 text-slate-700 dark:text-slate-300">
                            {formatCurrency(base)}
                          </td>
                          <td className="px-4 py-4 text-slate-700 dark:text-slate-300">
                            <p className="font-medium">
                              {student.scholarship_name || "Ninguna"}
                            </p>
                            <p className="mt-1 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                              {formatCurrency(discount)}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 font-semibold text-slate-900 dark:text-slate-100">
                            {formatCurrency(net)}
                          </td>
                          <td className="px-4 py-4 text-right">
                            <button
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:border-indigo-200 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-300 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/50"
                              type="button"
                              onClick={() => startEditing(student)}
                            >
                              Editar
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {filteredStudents.length > 0 && (
              <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Mostrando {(activePage - 1) * STUDENTS_PER_PAGE + 1}–
                  {Math.min(
                    activePage * STUDENTS_PER_PAGE,
                    filteredStudents.length,
                  )}{" "}
                  de {filteredStudents.length}
                </p>
                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <button
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    type="button"
                    onClick={() => setCurrentPage(activePage - 1)}
                    disabled={activePage === 1}
                  >
                    Anterior
                  </button>
                  <span
                    aria-live="polite"
                    className="whitespace-nowrap text-sm font-medium text-slate-600 dark:text-slate-300"
                  >
                    Página {activePage} de {totalPages}
                  </span>
                  <button
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    type="button"
                    onClick={() => setCurrentPage(activePage + 1)}
                    disabled={activePage === totalPages}
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            )}
            {errorMessage && (
              <p className="border-t border-slate-100 px-5 py-3 text-xs text-rose-600 dark:border-slate-800 dark:text-rose-400">
                {errorMessage}
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
