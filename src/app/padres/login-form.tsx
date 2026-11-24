"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { loginParentPortal } from "./actions";

const inputClassName =
  "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100";

export default function ParentPortalLoginForm() {
  const router = useRouter();
  const [cedula, setCedula] = useState("");
  const [pin, setPin] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const result = await loginParentPortal(cedula, pin);
      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }
      router.replace("/padres/dashboard");
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudo validar el acceso al portal.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <div>
        <label
          className="text-sm font-semibold text-slate-700"
          htmlFor="student-cedula"
        >
          Cédula del estudiante
        </label>
        <input
          id="student-cedula"
          className={inputClassName}
          autoComplete="username"
          inputMode="text"
          maxLength={20}
          value={cedula}
          onChange={(event) => setCedula(event.target.value.toUpperCase())}
          placeholder="Ingresa la cédula registrada"
          required
        />
      </div>
      <div>
        <label
          className="text-sm font-semibold text-slate-700"
          htmlFor="student-pin"
        >
          PIN de acceso
        </label>
        <input
          id="student-pin"
          className={inputClassName}
          type="password"
          autoComplete="current-password"
          inputMode="numeric"
          pattern="[0-9]{4}"
          maxLength={4}
          value={pin}
          onChange={(event) =>
            setPin(event.target.value.replace(/\D/g, "").slice(0, 4))
          }
          placeholder="••••"
          aria-describedby="portal-pin-help"
          required
        />
        <p id="portal-pin-help" className="mt-2 text-xs leading-5 text-slate-500">
          Solicita el PIN de 4 dígitos en la institución. Por seguridad, se bloquean
          temporalmente los intentos fallidos.
        </p>
      </div>

      {errorMessage && (
        <p
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          role="alert"
        >
          {errorMessage}
        </p>
      )}

      <button
        className="flex min-h-12 w-full items-center justify-center rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-not-allowed disabled:opacity-60"
        type="submit"
        disabled={isSubmitting || cedula.trim().length < 6 || pin.length !== 4}
      >
        {isSubmitting ? "Verificando..." : "Consultar estado de cuenta"}
      </button>
    </form>
  );
}
