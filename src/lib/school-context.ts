import { supabase } from "@/lib/supabase";

export async function getActiveSchoolId(): Promise<string> {
  if (!supabase) {
    throw new Error(
      "Configura NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    throw new Error(`No se pudo validar la sesión: ${authError.message}`);
  }

  if (!user) {
    throw new Error("Debes iniciar sesión para acceder a los datos del colegio.");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("school_id")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    throw new Error(`No se pudo obtener el colegio del usuario: ${profileError.message}`);
  }

  const schoolId = profile?.school_id?.trim();
  if (!schoolId) {
    throw new Error("El usuario autenticado no tiene un colegio asignado.");
  }

  return schoolId;
}
