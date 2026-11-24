'use client';

import Link from 'next/link';
import { loginDemoAction } from "./actions";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 selection:bg-indigo-500 selection:text-white">
      {/* Navbar Superior */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-slate-950/80 backdrop-blur-md border-b border-slate-800/60">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-gradient-to-tr from-indigo-600 to-violet-500 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-600/30">
              <span className="text-white font-bold text-lg">E</span>
            </div>
            <span className="text-xl font-bold tracking-tight text-white">EduControl <span className="text-indigo-400">SaaS</span></span>
          </div>

<nav className="hidden md:flex items-center space-x-8 text-sm font-medium text-slate-300">
  <a href="#beneficios" className="hover:text-indigo-400 transition">Beneficios</a>
  <a href="#precios" className="hover:text-indigo-400 transition">Planes y Precios</a>
  
  {/* Formulario con botón estilizado como enlace de texto */}
  <form action={loginDemoAction} className="inline m-0 p-0">
    <button
      type="submit"
      className="bg-transparent border-0 p-0 m-0 cursor-pointer text-sm font-medium text-slate-300 hover:text-indigo-400 transition"
    >
      Demo en vivo
    </button>
  </form>
</nav>

          <div className="flex items-center space-x-4">
            <Link href="/login" className="px-5 py-2.5 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700/60 rounded-xl transition shadow-sm">
              Acceso Institucional
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-36 pb-20 px-6 relative overflow-hidden">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-indigo-600/15 blur-[120px] rounded-full pointer-events-none"></div>

        <div className="max-w-4xl mx-auto text-center relative z-10">
          <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold uppercase tracking-wider mb-6">
            <span>🚀 LA PLATAFORMA DE GESTIÓN FINANCIERA INSTITUCIONAL EN ECUADOR</span>
          </div>
          <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight text-white mb-6 leading-tight">
            Toma el control total de tu caja y elimina la morosidad escolar
          </h1>
          <p className="text-lg md:text-xl text-slate-400 mb-10 max-w-2xl mx-auto leading-relaxed">
            Digitaliza la cobranza de pensiones, automatiza los reportes diarios y brinda una experiencia moderna a tus familias. Cero errores de caja, menos carga para tu equipo y total tranquilidad para tu institución.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <form action={loginDemoAction} className="w-full sm:w-auto">
              <button type="submit" className="w-full px-8 py-4 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-2xl shadow-xl shadow-indigo-600/25 transition duration-300 hover:scale-105">
                Ver Demo en Vivo
              </button>
            </form>
            <a href="#precios" className="w-full sm:w-auto px-8 py-4 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 font-semibold rounded-2xl transition duration-300 hover:scale-105">
              Ver Planes de Fundador
            </a>
          </div>
        </div>
      </section>

      {/* Beneficios para cada perfil de decisión */}
      <section id="beneficios" className="py-24 px-6 relative border-t border-slate-800/50">
        <div className="absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-indigo-950/20 to-transparent pointer-events-none"></div>
        <div className="max-w-7xl mx-auto relative">
          <div className="text-center mb-14">
            <p className="text-indigo-400 text-xs font-semibold uppercase tracking-[0.2em] mb-4">
              Una plataforma, cuatro perspectivas
            </p>
            <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
              Confianza para cada decisión del colegio
            </h2>
            <p className="text-slate-400 max-w-2xl mx-auto leading-relaxed">
              Control financiero, gestión moderna y operaciones ordenadas en una sola plataforma.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <article className="group bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl transition duration-300 hover:-translate-y-1 hover:border-indigo-500/50">
              <div className="flex items-center justify-between mb-8">
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 rounded-full px-3 py-1.5">
                  Resultados
                </span>
                <span aria-hidden="true" className="text-sm font-mono text-slate-600">01</span>
              </div>
              <h3 className="text-xl font-semibold text-white mb-3">Dirección con control</h3>
              <p className="text-sm leading-relaxed text-slate-400 mb-6">
                Visualiza la morosidad y las métricas financieras para decidir con claridad y anticipación.
              </p>
              <p className="text-xs font-medium text-slate-300 border-t border-slate-800 pt-4">
                Más visibilidad. Mejores decisiones.
              </p>
            </article>

            <article className="group bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl transition duration-300 hover:-translate-y-1 hover:border-violet-500/50">
              <div className="flex items-center justify-between mb-8">
                <span className="text-xs font-semibold uppercase tracking-wider text-violet-300 bg-violet-500/10 border border-violet-500/20 rounded-full px-3 py-1.5">
                  Innovación
                </span>
                <span aria-hidden="true" className="text-sm font-mono text-slate-600">02</span>
              </div>
              <h3 className="text-xl font-semibold text-white mb-3">Una institución que evoluciona</h3>
              <p className="text-sm leading-relaxed text-slate-400 mb-6">
                Moderniza la gestión escolar con herramientas digitales que fortalecen la imagen y el prestigio institucional.
              </p>
              <p className="text-xs font-medium text-slate-300 border-t border-slate-800 pt-4">
                Modernidad que inspira confianza.
              </p>
            </article>

            <article className="group bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl transition duration-300 hover:-translate-y-1 hover:border-sky-500/50">
              <div className="flex items-center justify-between mb-8">
                <span className="text-xs font-semibold uppercase tracking-wider text-sky-300 bg-sky-500/10 border border-sky-500/20 rounded-full px-3 py-1.5">
                  Procesos
                </span>
                <span aria-hidden="true" className="text-sm font-mono text-slate-600">03</span>
              </div>
              <h3 className="text-xl font-semibold text-white mb-3">Operaciones en armonía</h3>
              <p className="text-sm leading-relaxed text-slate-400 mb-6">
                Ordena la información de matrículas y facilita una operación diaria más clara para todo el equipo.
              </p>
              <p className="text-xs font-medium text-slate-300 border-t border-slate-800 pt-4">
                Menos fricción en cada proceso.
              </p>
            </article>

            <article className="group bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl transition duration-300 hover:-translate-y-1 hover:border-emerald-500/50">
              <div className="flex items-center justify-between mb-8">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-3 py-1.5">
                  Datos
                </span>
                <span aria-hidden="true" className="text-sm font-mono text-slate-600">04</span>
              </div>
              <h3 className="text-xl font-semibold text-white mb-3">Finanzas con trazabilidad</h3>
              <p className="text-sm leading-relaxed text-slate-400 mb-6">
                Sigue cada movimiento de caja y mantén registros claros para una gestión contable más precisa.
              </p>
              <p className="text-xs font-medium text-slate-300 border-t border-slate-800 pt-4">
                Cada ingreso, siempre visible.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* Sección de planes del Programa de Escuelas Fundadoras */}
      <section id="precios" className="py-24 px-6 relative bg-slate-900/30 border-t border-slate-800/50">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <div className="inline-flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3 px-5 py-3 mb-8 rounded-2xl bg-indigo-500/10 border border-indigo-400/30 text-sm text-indigo-200">
              <span className="font-semibold text-white">Programa de Escuelas Fundadoras</span>
              <span className="hidden sm:inline text-indigo-400" aria-hidden="true">·</span>
              <span>15 cupos limitados</span>
              <span className="hidden sm:inline text-indigo-400" aria-hidden="true">·</span>
              <span>Tarifa congelada de por vida</span>
            </div>
            <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">El plan ideal para cada etapa de tu escuela</h2>
            <p className="text-slate-400 max-w-xl mx-auto">Aprovecha los precios fundadores mensuales antes de que se agoten los cupos.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {/* Plan Micro */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-8 shadow-2xl flex flex-col justify-between transition duration-300 hover:scale-[1.02] hover:border-indigo-500/50">
              <div>
                <div className="inline-block px-3.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-400 text-xs font-semibold uppercase tracking-wider mb-4">
                  Guarderías e inicial
                </div>
                <h3 className="text-2xl font-bold text-white mb-2">Plan Micro</h3>
                <p className="text-slate-400 text-sm mb-6">Todo lo esencial para organizar guarderías y centros de educación inicial.</p>

                <div className="mb-8">
                  <p className="text-sm text-slate-400 mb-1">60 - 100 estudiantes</p>
                  <div className="flex items-baseline gap-2">
                    <del className="text-lg text-slate-500">$119</del>
                    <span className="text-4xl font-extrabold text-white">$89</span>
                    <span className="text-slate-400">/ mes</span>
                  </div>
                  <p className="text-xs font-medium text-indigo-300 mt-2">7 cupos fundadores</p>
                </div>

                <ul className="space-y-4 text-sm text-slate-300 mb-8">
                  <li className="flex items-center"><span className="text-indigo-400 mr-2">✓</span> Gestión de 60 a 100 estudiantes</li>
                  <li className="flex items-center"><span className="text-indigo-400 mr-2">✓</span> Control de caja y cobros</li>
                  <li className="flex items-center"><span className="text-indigo-400 mr-2">✓</span> Gestión de matrículas</li>
                  <li className="flex items-center"><span className="text-indigo-400 mr-2">✓</span> Reportes financieros</li>
                </ul>
              </div>

              <Link href="/login" className="w-full py-3.5 bg-slate-800 hover:bg-indigo-600 text-white font-semibold rounded-xl text-center transition duration-200">
                Elegir Plan Micro
              </Link>
            </div>

            {/* Plan Pro */}
            <div className="bg-gradient-to-b from-indigo-950/60 to-slate-900 border-2 border-indigo-500/80 rounded-3xl p-8 shadow-2xl relative flex flex-col justify-between transition duration-300 hover:scale-[1.02]">
              <div className="absolute -top-4 right-8 bg-indigo-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider shadow-lg">
                Más elegido
              </div>

              <div>
                <div className="inline-block px-3.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 text-xs font-semibold uppercase tracking-wider mb-4">
                  Escuelas en crecimiento
                </div>
                <h3 className="text-2xl font-bold text-white mb-2">Plan Pro</h3>
                <p className="text-slate-300 text-sm mb-6">Todo lo necesario para gestionar con orden una institución en crecimiento.</p>

                <div className="mb-8">
                  <p className="text-sm text-slate-300 mb-1">101 - 300 estudiantes</p>
                  <div className="flex items-baseline gap-2">
                    <del className="text-lg text-slate-400">$219</del>
                    <span className="text-4xl font-extrabold text-white">$149</span>
                    <span className="text-slate-300">/ mes</span>
                  </div>
                  <p className="text-xs font-medium text-indigo-200 mt-2">5 cupos fundadores</p>
                </div>

                <ul className="space-y-4 text-sm text-slate-200 mb-8">
                  <li className="flex items-center"><span className="text-indigo-400 mr-2">✓</span> Gestión de 101 a 300 estudiantes</li>
                  <li className="flex items-center"><span className="text-indigo-400 mr-2">✓</span> Control de caja y cobros</li>
                  <li className="flex items-center"><span className="text-indigo-400 mr-2">✓</span> Gestión de matrículas</li>
                  <li className="flex items-center"><span className="text-indigo-400 mr-2">✓</span> Reportes financieros y de caja</li>
                  <li className="flex items-center"><span className="text-indigo-400 mr-2">✓</span> Acceso administrativo y de caja</li>
                </ul>
              </div>

              <Link href="/login" className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-center transition duration-200 shadow-lg shadow-indigo-600/30">
                Elegir Plan Pro
              </Link>
            </div>

            {/* Plan Business */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-8 shadow-2xl flex flex-col justify-between transition duration-300 hover:scale-[1.02] hover:border-indigo-500/50">
              <div>
                <div className="inline-block px-3.5 py-1 rounded-lg bg-purple-500/10 text-purple-400 text-xs font-semibold uppercase tracking-wider mb-4">
                  Colegios consolidados
                </div>
                <h3 className="text-2xl font-bold text-white mb-2">Plan Business</h3>
                <p className="text-slate-400 text-sm mb-6">Más capacidad y herramientas para colegios consolidados y sus equipos.</p>

                <div className="mb-8">
                  <p className="text-sm text-slate-400 mb-1">301 - 800+ estudiantes</p>
                  <div className="flex items-baseline gap-2">
                    <del className="text-lg text-slate-500">$449</del>
                    <span className="text-4xl font-extrabold text-white">$299</span>
                    <span className="text-slate-400">/ mes</span>
                  </div>
                  <p className="text-xs font-medium text-purple-300 mt-2">3 cupos fundadores</p>
                </div>

                <ul className="space-y-4 text-sm text-slate-300 mb-8">
                  <li className="flex items-center"><span className="text-purple-400 mr-2">✓</span> Gestión de 301 a 800+ estudiantes</li>
                  <li className="flex items-center"><span className="text-purple-400 mr-2">✓</span> Control de caja y cobros</li>
                  <li className="flex items-center"><span className="text-purple-400 mr-2">✓</span> Gestión de matrículas</li>
                  <li className="flex items-center"><span className="text-purple-400 mr-2">✓</span> Reportes financieros y de caja</li>
                  <li className="flex items-center"><span className="text-purple-400 mr-2">✓</span> Múltiples cajeros y roles</li>
                  <li className="flex items-center"><span className="text-purple-400 mr-2">✓</span> Alertas automáticas de morosidad</li>
                  <li className="flex items-center"><span className="text-purple-400 mr-2">✓</span> Soporte prioritario</li>
                </ul>
              </div>

              <Link href="/login" className="w-full py-3.5 bg-slate-800 hover:bg-purple-600 text-white font-semibold rounded-xl text-center transition duration-200">
                Elegir Plan Business
              </Link>
            </div>

          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-6 border-t border-slate-800 text-center text-slate-500 text-sm">
        <p>© 2026 EduControl SaaS. Diseñado para directores que exigen control financiero absoluto y resultados sin fricciones. 🚀</p>
      </footer>
    </div>
  );
}