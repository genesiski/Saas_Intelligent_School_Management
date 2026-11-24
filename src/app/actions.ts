"use server";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DEMO_ACCOUNT_EMAIL } from "@/lib/demo-account";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";


export async function loginAction(
  _previousState: { message: string },
  formData: FormData,
) {
  const emailValue = formData.get("email");
  const passwordValue = formData.get("password");
  const email = typeof emailValue === "string" ? emailValue.trim().toLowerCase() : "";
  const password = typeof passwordValue === "string" ? passwordValue : "";

  if (!email || !password) {
    return { message: "Ingresa un correo y una contraseña válidos." };
  }

  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    return { message: "No se pudo conectar con el servicio de acceso." };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return { message: error?.message || "Credenciales incorrectas." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("school_id")
    .eq("id", data.user.id)
    .maybeSingle();

  const schoolId = profile?.school_id?.trim();
  if (profileError || !schoolId) {
    await supabase.auth.signOut();
    return { message: "La cuenta no tiene un colegio asignado. Contacta al administrador." };
  }

  redirect("/dashboard");
}

export async function loginDemoAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();

  const { error } = await supabase.auth.signInWithPassword({
    email: DEMO_ACCOUNT_EMAIL,
    password: "Password123*",
  });

  if (error) {
    throw new Error("Error al iniciar la demo automática.");
  }

  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function loginPadresAction(
  _previousState: { message: string },
  formData: FormData,
) {
  const cedula = formData.get("cedula")?.toString().trim();
  const pin = formData.get("pin")?.toString().trim();

  if (!cedula || !pin) {
    return { message: "Por favor, ingresa la cédula y el PIN de acceso." };
  }

  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    return { message: "No se pudo conectar con el servicio." };
  }

  // 1. Buscamos al estudiante por su cédula y verificamos su PIN
  const { data: student, error } = await supabase
    .from("students")
    .select("id, full_name, cedula, pin_hash, portal_enabled, school_id")
    .eq("cedula", cedula)
    .maybeSingle();

  if (error || !student) {
    return { message: "Cédula no encontrada en el sistema." };
  }

  if (student.portal_enabled === false) {
    return { message: "El portal de este estudiante se encuentra temporalmente deshabilitado." };
  }

  // 2. Validamos el PIN (asegúrate de que en tu BD coincida el texto o el hash)
  if (student.pin_hash !== pin) {
    return { message: "PIN incorrecto. Verifica los datos e intenta de nuevo." };
  }

  // 3. Creamos una cookie de sesión segura para el padre por 24 horas
  const cookieStore = await cookies();
  cookieStore.set("parent_student_session", student.id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24, // 1 día
    path: "/",
  });

  redirect("/padres/dashboard");
}

export async function logoutPadresAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete("parent_student_session");
  redirect("/padres");
}