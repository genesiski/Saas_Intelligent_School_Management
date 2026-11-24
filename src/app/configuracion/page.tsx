"use client";

import { useState, type FormEvent } from "react";
import {
  type InstitutionSettings,
  getAcademicYearPeriods,
  getDefaultCurrentPensionPeriod,
  useCurrentMonthSnapshot,
  type InstitutionScholarship,
  PENSION_MONTHS,
  SCHOOL_LEVELS,
  type SchoolLevel,
  saveInstitutionSettings,
  useInstitutionSettings,
} from "@/lib/institution-settings";

type SettingsDraft = {
  enrollmentFees: Record<SchoolLevel, string>;
  pensionFees: Record<SchoolLevel, string>;
  academicYear: string;
  activePensionMonths: number[];
  scholarships: Array<{
    name: string;
    discountType: InstitutionScholarship["discountType"];
    defaultValue: string;
  }>;
};

function toDraft(settings: InstitutionSettings): SettingsDraft {
  const formatFees = (fees: Record<SchoolLevel, number | null>) =>
    Object.fromEntries(
      SCHOOL_LEVELS.map(({ key }) => [
        key,
        fees[key] === null ? "" : String(fees[key]),
      ]),
    ) as Record<SchoolLevel, string>;

  return {
    enrollmentFees: formatFees(settings.enrollmentFees),
    pensionFees: formatFees(settings.pensionFees),
    academicYear: settings.academicYear,
    activePensionMonths: settings.activePensionMonths,
    scholarships: settings.scholarships.map((scholarship) => ({
      ...scholarship,
      defaultValue: String(scholarship.defaultValue),
    })),
  };
}

function parseFees(
  fees: Record<SchoolLevel, string>,
  label: string,
): Record<SchoolLevel, number | null> {
  return Object.fromEntries(
    SCHOOL_LEVELS.map(({ key, label: levelLabel }) => {
      const rawAmount = fees[key].trim();
      if (!rawAmount) return [key, null];

      const amount = Number(rawAmount);
      if (!Number.isFinite(amount) || amount < 0) {
        throw new Error(
          `Ingresa un valor válido para ${label} de ${levelLabel}.`,
        );
      }

      return [key, Math.round((amount + Number.EPSILON) * 100) / 100];
    }),
  ) as Record<SchoolLevel, number | null>;
}

const inputClassName =
  "mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500 dark:focus:ring-indigo-950";

export default function ConfiguracionPage() {
  const settings = useInstitutionSettings();
  const currentMonth = useCurrentMonthSnapshot();
  const [draft, setDraft] = useState<SettingsDraft | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const values = draft ?? toDraft(settings);
  const currentPensionPeriod = getDefaultCurrentPensionPeriod(
    values.academicYear,
    values.activePensionMonths,
    currentMonth,
  );
  const currentPensionPeriodDetails = getAcademicYearPeriods(
    values.academicYear,
  ).find((period) => period.value === currentPensionPeriod);

  function updateFee(
    kind: "enrollmentFees" | "pensionFees",
    level: SchoolLevel,
    amount: string,
  ) {
    setDraft((current) => {
      const next = current ?? toDraft(settings);
      return {
        ...next,
        [kind]: { ...next[kind], [level]: amount },
      };
    });
    setErrorMessage("");
    setSuccessMessage("");
  }

  function updateActiveMonth(month: number, isActive: boolean) {
    setDraft((current) => {
      const next = current ?? toDraft(settings);
      const activePensionMonths = isActive
        ? [...new Set([...next.activePensionMonths, month])]
        : next.activePensionMonths.filter((activeMonth) => activeMonth !== month);

      return {
        ...next,
        activePensionMonths,
      };
    });
    setErrorMessage("");
    setSuccessMessage("");
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const academicYear = values.academicYear.trim();
      if (!/^\d{4}\s*[-–]\s*\d{4}$/.test(academicYear)) {
        throw new Error("Usa el formato de año lectivo 2026 - 2027.");
      }

      const yearParts = academicYear.match(/^(\d{4})\s*[-–]\s*(\d{4})$/);
      if (
        !yearParts ||
        Number(yearParts[2]) !== Number(yearParts[1]) + 1
      ) {
        throw new Error(
          "El año lectivo debe incluir dos años consecutivos, por ejemplo 2026 - 2027.",
        );
      }

      if (values.activePensionMonths.length === 0) {
        throw new Error("Activa al menos un mes para el cobro de pensiones.");
      }

      const scholarshipNames = new Set<string>();
      const scholarships = values.scholarships.map((scholarship) => {
        const name = scholarship.name.trim();
        const normalizedName = name.toLocaleLowerCase("es");
        const defaultValue = Number(scholarship.defaultValue);
        const isNone = normalizedName === "ninguna";

        if (!name) {
          throw new Error("Cada beca debe tener un nombre.");
        }
        if (scholarshipNames.has(normalizedName)) {
          throw new Error(`El tipo de beca "${name}" está repetido.`);
        }
        scholarshipNames.add(normalizedName);
        if (
          !Number.isFinite(defaultValue) ||
          defaultValue < 0 ||
          (scholarship.discountType === "percentage" && defaultValue > 100)
        ) {
          throw new Error(
            scholarship.discountType === "percentage"
              ? `El porcentaje de "${name}" debe estar entre 0 y 100.`
              : `Ingresa un monto válido para "${name}".`,
          );
        }

        return {
          name,
          discountType: isNone ? "amount" as const : scholarship.discountType,
          defaultValue: isNone
            ? 0
            : Math.round((defaultValue + Number.EPSILON) * 100) / 100,
        };
      });

      if (!scholarshipNames.has("ninguna")) {
        throw new Error('Debes conservar la opción "Ninguna".');
      }

      saveInstitutionSettings({
        enrollmentFees: parseFees(values.enrollmentFees, "matrícula"),
        pensionFees: parseFees(values.pensionFees, "pensión"),
        academicYear,
        activePensionMonths: values.activePensionMonths,
        currentPensionPeriod: getDefaultCurrentPensionPeriod(
          academicYear,
          values.activePensionMonths,
          currentMonth,
        ),
        scholarships,
      });
      setDraft(null);
      setSuccessMessage(
        "Configuración guardada en este navegador y disponible para Caja.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudo guardar la configuración.",
      );
    }
  }

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8">
          <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
            Administración institucional
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">
            Configuración
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            Define las tarifas de matrícula y pensión por nivel, además del año
            lectivo vigente.
          </p>
        </header>

        {(errorMessage || successMessage) && (
          <div
            role={errorMessage ? "alert" : "status"}
            className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
              errorMessage
                ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"
                : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200"
            }`}
          >
            {errorMessage || successMessage}
          </div>
        )}

        <form className="space-y-6" onSubmit={handleSave}>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-7">
            <div className="mb-5">
              <h2 className="text-lg font-semibold">Año lectivo actual</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Se conserva como referencia institucional.
              </p>
            </div>
            <label
              className="block max-w-sm text-sm font-medium text-slate-700 dark:text-slate-300"
              htmlFor="academic-year"
            >
              Año lectivo
              <input
                id="academic-year"
                className={inputClassName}
                type="text"
                inputMode="text"
                placeholder="2026 - 2027"
                value={values.academicYear}
                onChange={(event) => {
                  const academicYear = event.target.value;
                  setDraft((current) => {
                    const next = current ?? toDraft(settings);

                    return {
                      ...next,
                      academicYear,
                    };
                  });
                  setErrorMessage("");
                  setSuccessMessage("");
                }}
                required
              />
            </label>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-7">
            <div className="mb-5">
              <h2 className="text-lg font-semibold">
                Meses del año lectivo
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Activa los meses en los que se cobran pensiones. El período
                vigente se sincroniza automáticamente con el mes actual del
                ciclo abril-marzo.
              </p>
            </div>

            <fieldset>
              <legend className="mb-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                Meses habilitados para cobro
              </legend>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {PENSION_MONTHS.map(({ month, label }) => {
                  const isActive = values.activePensionMonths.includes(month);
                  const isCurrentPeriod =
                    month === currentPensionPeriodDetails?.month;
                  return (
                    <label
                      key={month}
                      className={`flex cursor-pointer items-center justify-between rounded-xl border px-4 py-3 text-sm transition-colors ${
                        isActive
                          ? "border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-100"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 accent-indigo-600 focus:ring-indigo-500 dark:border-slate-600"
                          type="checkbox"
                          checked={isActive}
                          onChange={(event) =>
                            updateActiveMonth(month, event.target.checked)
                          }
                        />
                        <span className="font-medium">{label}</span>
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          isActive
                            ? "text-indigo-700 dark:text-indigo-300"
                            : "text-slate-400 dark:text-slate-500"
                        }`}
                      >
                        {isCurrentPeriod
                          ? "Período vigente"
                          : isActive
                            ? "Activo"
                            : "Inactivo"}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div
              className="mt-6 max-w-md rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 dark:border-indigo-900/70 dark:bg-indigo-950/40"
              role="status"
              aria-live="polite"
            >
              <p className="text-sm font-semibold text-indigo-900 dark:text-indigo-100">
                Período vigente:{" "}
                {currentPensionPeriodDetails
                  ? `${currentPensionPeriodDetails.label} ${currentPensionPeriod.slice(0, 4)}`
                  : "No hay períodos activos"}
              </p>
              <p className="mt-1 text-xs text-indigo-700 dark:text-indigo-300">
                Se sincroniza automáticamente con el mes actual del sistema.
                Si ese mes no está activo en el ciclo lectivo, se usa el primer
                período habilitado.
              </p>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-7">
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold">
                  Becas y descuentos institucionales
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Define las opciones disponibles y el descuento sugerido al
                  seleccionar cada beca al matricular un estudiante.
                </p>
              </div>
              <button
                className="shrink-0 rounded-xl border border-indigo-200 px-4 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300 dark:hover:bg-indigo-950/50"
                type="button"
                onClick={() => {
                  setDraft((current) => ({
                    ...(current ?? toDraft(settings)),
                    scholarships: [
                      ...(current ?? toDraft(settings)).scholarships,
                      {
                        name: "",
                        discountType: "amount",
                        defaultValue: "0",
                      },
                    ],
                  }));
                  setErrorMessage("");
                  setSuccessMessage("");
                }}
              >
                Agregar beca
              </button>
            </div>

            <div className="space-y-3">
              {values.scholarships.map((scholarship, index) => {
                const isNone =
                  scholarship.name.trim().toLocaleLowerCase("es") === "ninguna";

                function updateScholarship(
                  updates: Partial<(typeof values.scholarships)[number]>,
                ) {
                  setDraft((current) => {
                    const next = current ?? toDraft(settings);
                    return {
                      ...next,
                      scholarships: next.scholarships.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, ...updates } : item,
                      ),
                    };
                  });
                  setErrorMessage("");
                  setSuccessMessage("");
                }

                return (
                  <div
                    className="grid gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700 sm:grid-cols-[minmax(0,1.3fr)_minmax(130px,0.8fr)_minmax(130px,0.8fr)_auto] sm:items-end"
                    key={`${index}-${scholarship.name}`}
                  >
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Nombre
                      <input
                        className={inputClassName}
                        type="text"
                        maxLength={80}
                        placeholder="Ej. Beca académica"
                        value={scholarship.name}
                        disabled={isNone}
                        onChange={(event) =>
                          updateScholarship({ name: event.target.value })
                        }
                        required
                      />
                    </label>
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Tipo de descuento
                      <select
                        className={inputClassName}
                        value={scholarship.discountType}
                        disabled={isNone}
                        onChange={(event) =>
                          updateScholarship({
                            discountType: event.target.value as
                              | "amount"
                              | "percentage",
                            defaultValue: "0",
                          })
                        }
                      >
                        <option value="amount">Monto fijo ($)</option>
                        <option value="percentage">Porcentaje (%)</option>
                      </select>
                    </label>
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Valor por defecto
                      <input
                        className={inputClassName}
                        type="number"
                        min="0"
                        max={
                          scholarship.discountType === "percentage"
                            ? "100"
                            : undefined
                        }
                        step="0.01"
                        inputMode="decimal"
                        value={isNone ? "0" : scholarship.defaultValue}
                        disabled={isNone}
                        onChange={(event) =>
                          updateScholarship({
                            defaultValue: event.target.value,
                          })
                        }
                        required
                      />
                    </label>
                    {isNone ? (
                      <span className="pb-3 text-xs text-slate-500 dark:text-slate-400">
                        Opción obligatoria
                      </span>
                    ) : (
                      <button
                        className="rounded-xl px-3 py-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40"
                        type="button"
                        onClick={() => {
                          setDraft((current) => {
                            const next = current ?? toDraft(settings);
                            return {
                              ...next,
                              scholarships: next.scholarships.filter(
                                (_, itemIndex) => itemIndex !== index,
                              ),
                            };
                          });
                          setErrorMessage("");
                          setSuccessMessage("");
                        }}
                        aria-label={`Eliminar beca ${scholarship.name || index + 1}`}
                      >
                        Eliminar
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {(
            [
              {
                key: "enrollmentFees",
                title: "Valores de matrícula",
                description:
                  "Costo de matrícula por nivel. Si se deja vacío, Caja conserva el valor predeterminado de $60.",
              },
              {
                key: "pensionFees",
                title: "Pensiones base",
                description:
                  "Monto mensual por nivel. Si se deja vacío, Caja utiliza la pensión registrada en cada estudiante.",
              },
            ] as const
          ).map((group) => (
            <section
              key={group.key}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-7"
            >
              <div className="mb-5">
                <h2 className="text-lg font-semibold">{group.title}</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {group.description}
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                {SCHOOL_LEVELS.map(({ key, label }) => (
                  <label
                    className="text-sm font-medium text-slate-700 dark:text-slate-300"
                    htmlFor={`${group.key}-${key}`}
                    key={key}
                  >
                    {label}
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 mt-1.5 -translate-y-1/2 text-sm text-slate-400 dark:text-slate-500">
                        $
                      </span>
                      <input
                        id={`${group.key}-${key}`}
                        className={`${inputClassName} pl-8`}
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="Sin configurar"
                        value={values[group.key][key]}
                        onChange={(event) =>
                          updateFee(group.key, key, event.target.value)
                        }
                      />
                    </div>
                  </label>
                ))}
              </div>
            </section>
          ))}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              type="button"
              onClick={() => {
                setDraft(null);
                setErrorMessage("");
                setSuccessMessage("");
              }}
            >
              Descartar cambios
            </button>
            <button
              className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 dark:focus:ring-indigo-900"
              type="submit"
            >
              Guardar configuración
            </button>
          </div>
          <p className="text-right text-xs text-slate-500 dark:text-slate-400">
            Se guarda localmente en este navegador.
          </p>
        </form>
      </div>
    </div>
  );
}
