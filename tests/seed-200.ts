import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const supabase = createClient(supabaseUrl, supabaseKey);

const nombres = ['Carlos', 'Valeria', 'Mateo', 'Sofia', 'Luis', 'Camila', 'Diego', 'Lucia', 'Javier', 'Elena'];
const apellidos = ['Mora', 'Vélez', 'López', 'Rojas', 'Guerrero', 'Mendoza', 'Torres', 'Castillo', 'Vargas', 'Silva'];
const cursos = ['Inicial 1', 'Inicial 2', '1ro de Básica', '5to de Básica', '7mo de Básica', '1ro de Bachillerato', '3ro de Bachillerato'];

async function seedStudents() {
  console.log('🚀 Iniciando inserción masiva de 200 estudiantes en Supabase...');

  const estudiantesBatch = [];

  for (let i = 1; i <= 200; i++) {
    const nombre = `${nombres[i % nombres.length]} ${nombres[(i + 1) % nombres.length]}`;
    const apellido = `${apellidos[i % apellidos.length]} ${apellidos[(i + 2) % apellidos.length]}`;
    const cedula = `095${String(i).padStart(7, '0')}`;
    const celular = `09${String(50000000 + i).padStart(8, '0')}`;
    const curso = cursos[i % cursos.length];
    
    let pensionBase = 45.00;
    if (curso.includes('Bachillerato')) pensionBase = 60.00;
    if (curso.includes('Inicial')) pensionBase = 35.00;

    estudiantesBatch.push({
      full_name: `${nombre} ${apellido}`,
      guardian_name: `Representante ${apellido}`,
      cedula_or_id: cedula,
      guardian_phone: celular,
      grade_level: curso,
      monthly_fee: pensionBase,
      discount_amount: 0.00,
      discount_type: 'fixed',
      scholarship_name: 'Ninguna',
      scholarship_type: 'Ninguna',
      scholarship_amount: 0.00,
      enrollment_date: '2026-11-01T00:00:00Z'
    });
  }

  for (let j = 0; j < estudiantesBatch.length; j += 50) {
    const chunk = estudiantesBatch.slice(j, j + 50);
    const { error } = await supabase.from('students').insert(chunk);

    if (error) {
      console.error(`❌ Error en el bloque ${j / 50 + 1}:`, error.message);
    } else {
      console.log(`✅ Bloque ${j / 50 + 1} (${chunk.length} estudiantes) insertado con éxito.`);
    }
  }

  console.log('🎉 ¡Carga masiva completada exitosamente!');
}

seedStudents();