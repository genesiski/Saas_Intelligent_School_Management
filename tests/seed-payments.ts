import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";

const supabase = createClient(supabaseUrl, supabaseKey);

type PaymentSeed = {
  student_id: string;
  payment_period: string;
  amount: number;
  payment_method: string;
  concept: string;
  payment_type: string;
  remaining_balance: number;
  received_at: string;
  created_at: string;
};

async function seedPayments() {
  console.log("🚀 Generando pagos distribuidos en múltiples meses del 2026...");

  await supabase
    .from("payments")
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000");

  const { data: students, error: studentError } = await supabase
    .from("students")
    .select("id, monthly_fee");

  if (studentError || !students || students.length === 0) {
    console.error("❌ No se encontraron estudiantes.", studentError);
    return;
  }

  const paymentsBatch: PaymentSeed[] = [];
  const metodos = ["efectivo", "transferencia"];
  const mesesAnio = [
    "2026-03",
    "2026-04",
    "2026-05",
    "2026-06",
    "2026-07",
    "2026-08",
    "2026-09",
    "2026-10",
    "2026-11",
    "2026-12",
  ];

  students.forEach((student, index) => {
    const metodoPago = metodos[index % metodos.length];
    const monto = Number(student.monthly_fee ?? 45.0);
    const randomHour = String(8 + (index % 9)).padStart(2, "0");
    const randomMinute = String((index * 7) % 60).padStart(2, "0");

    mesesAnio.forEach((mes, mIndex) => {
      if ((index + mIndex) % 3 === 0) {
        const fechaPago = `${mes}-15T${randomHour}:${randomMinute}:00Z`;
        paymentsBatch.push({
          student_id: student.id,
          payment_period: mes,
          amount: monto,
          payment_method: metodoPago,
          concept: `Pensión Mes ${mes}`,
          payment_type: "Mes Actual",
          remaining_balance: 0.0,
          received_at: fechaPago,
          created_at: fechaPago,
        });
      } else if ((index + mIndex) % 5 === 0) {
        const fechaPago = `${mes}-20T${randomHour}:${randomMinute}:00Z`;
        paymentsBatch.push({
          student_id: student.id,
          payment_period: mes,
          amount: monto / 2,
          payment_method: metodoPago,
          concept: `Pensión ${mes} (Abono parcial)`,
          payment_type: "Mes Actual",
          remaining_balance: monto / 2,
          received_at: fechaPago,
          created_at: fechaPago,
        });
      }
    });
  });

  for (let j = 0; j < paymentsBatch.length; j += 50) {
    const chunk = paymentsBatch.slice(j, j + 50);
    const { error } = await supabase.from("payments").insert(chunk);

    if (error) {
      console.error(`❌ Error en bloque de pagos ${j / 50 + 1}:`, error.message);
    } else {
      console.log(`✅ Bloque de pagos ${j / 50 + 1} registrado con éxito.`);
    }
  }

  console.log("🎉 ¡Pagos distribuidos en todo el año generados con éxito!");
}

seedPayments();