"use server";

import { createHash, randomBytes } from "node:crypto";
import { compare, hash } from "bcryptjs";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const SESSION_COOKIE = "educontrol-parent-session";
const SESSION_LIFETIME_SECONDS = 60 * 60;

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

function hashValue(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function loginParentPortal(
  cedulaValue: string,
  pinValue: string,
): Promise<{ success: true } | { success: false; error: string }> {
  const cedula = cedulaValue.trim().toUpperCase();
  const pin = pinValue.trim();
  if (!/^[A-Z0-9]{6,20}$/.test(cedula) || !/^\d{4}$/.test(pin)) {
    return { success: false, error: "Verifica la cédula y el PIN ingresados." };
  }

  try {
    const identityHash = hashValue(cedula);
    const supabase = await createSupabaseServerClient();
    const { data: allowed, error: attemptError } = await supabase.rpc(
      "parent_portal_consume_login_attempt",
      { p_identity_hash: identityHash },
    );
    if (attemptError) {
      throw new Error(`No se pudo validar el acceso: ${attemptError.message}`);
    }
    if (!allowed) {
      return {
        success: false,
        error: "Demasiados intentos. Espera 15 minutos antes de volver a intentar.",
      };
    }

    const admin = createAdminClient();
    const { data: students, error: studentError } = await admin
      .from("students")
      .select("id, portal_pin_hash")
      .eq("cedula_or_id", cedula)
      .limit(10);
    if (studentError) {
      throw new Error(`No se pudo consultar el registro: ${studentError.message}`);
    }

    let matchedStudentId: string | null = null;
    for (const student of students ?? []) {
      if (
        student.portal_pin_hash &&
        await compare(pin, student.portal_pin_hash)
      ) {
        matchedStudentId = student.id;
        break;
      }
    }

    if (!matchedStudentId) {
      return { success: false, error: "Cédula o PIN incorrectos." };
    }

    const { error: resetError } = await admin
      .from("parent_portal_login_attempts")
      .delete()
      .eq("identity_hash", identityHash);
    if (resetError) {
      throw new Error(`No se pudo completar el acceso: ${resetError.message}`);
    }

    const rawToken = randomBytes(32).toString("base64url");
    const tokenHash = hashValue(rawToken);
    const expiresAt = new Date(
      Date.now() + SESSION_LIFETIME_SECONDS * 1000,
    ).toISOString();
    const { error: sessionError } = await admin
      .from("parent_portal_sessions")
      .insert({
        token_hash: tokenHash,
        student_id: matchedStudentId,
        expires_at: expiresAt,
      });
    if (sessionError) {
      throw new Error(`No se pudo iniciar la sesión: ${sessionError.message}`);
    }

    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE, rawToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/padres",
      maxAge: SESSION_LIFETIME_SECONDS,
    });
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "No se pudo iniciar sesión en el portal.",
    };
  }
}

export async function setStudentPortalPin(
  studentId: string,
  pinValue: string,
) {
  if (
    !studentId ||
    !/^\d{4}$/.test(pinValue) ||
    /^(\d)\1{3}$/.test(pinValue)
  ) {
    return {
      success: false,
      error: "El PIN debe tener 4 dígitos y no puede repetir el mismo dígito.",
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError) {
      throw new Error(`No se pudo validar la sesión: ${authError.message}`);
    }
    if (!user) {
      return { success: false, error: "Debes iniciar sesión como personal." };
    }

    const pinHash = await hash(pinValue, 12);
    const { data, error } = await supabase
      .from("students")
      .update({ portal_pin_hash: pinHash })
      .eq("id", studentId)
      .select("id")
      .maybeSingle();
    if (error) {
      throw new Error(`No se pudo guardar el PIN del portal: ${error.message}`);
    }
    if (!data) {
      return {
        success: false,
        error: "No tienes permiso para actualizar el estudiante seleccionado.",
      };
    }
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "No se pudo guardar el PIN del portal.",
    };
  }
}

export async function logoutParentPortal() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE)?.value;
  if (rawToken) {
    const admin = createAdminClient();
    const { error } = await admin
      .from("parent_portal_sessions")
      .delete()
      .eq("token_hash", hashValue(rawToken));
    if (error) {
      throw new Error(`No se pudo cerrar la sesión: ${error.message}`);
    }
  }
  cookieStore.delete(SESSION_COOKIE);
}
