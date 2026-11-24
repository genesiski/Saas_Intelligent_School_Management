import type { Metadata } from "next";
import Link from "next/link";
import ParentPortalLoginForm from "./login-form";

export default function PadresLoginPage() {
  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex items-center justify-center p-4">
      <div className="max-w-4xl w-full grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
        
        {/* Lado Izquierdo: Información */}
        <div className="space-y-6">
          <span className="inline-block px-3 py-1 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold rounded-full">
            EduControl · Portal de Padres
          </span>
          <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight">
            La información escolar de tu hijo, a tu alcance.
          </h1>
          <p className="text-slate-400 text-sm">
            Consulta pagos, saldos pendientes y comprobantes desde cualquier dispositivo.
          </p>

          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <span className="text-indigo-400 text-xl font-bold">✓</span>
              <h3 className="text-sm font-semibold text-slate-200 mt-2">Estado de cuenta claro</h3>
              <p className="text-xs text-slate-400 mt-1">Revisa períodos pagados y valores pendientes.</p>
            </div>
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <span className="text-indigo-400 text-xl font-bold">📄</span>
              <h3 className="text-sm font-semibold text-slate-200 mt-2">Historial disponible</h3>
              <p className="text-xs text-slate-400 mt-1">Consulta el detalle de los pagos registrados.</p>
            </div>
          </div>
        </div>

        {/* Lado Derecho: Tarjeta de Acceso */}
        <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl shadow-xl space-y-6">
          <div>
            <span className="text-indigo-400 text-xs font-semibold uppercase tracking-wider">Acceso seguro</span>
            <h2 className="text-2xl font-bold text-white mt-1">Ingresa al portal</h2>
            <p className="text-slate-400 text-xs mt-1">Usa la cédula del estudiante y el PIN entregado por la institución.</p>
          </div>

          <form className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Cédula del estudiante</label>
              <input 
                type="text" 
                placeholder="Ingresa la cédula registrada" 
                className="w-full px-4 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">PIN de acceso</label>
              <input 
                type="password" 
                maxLength={4}
                placeholder="••••" 
                className="w-full px-4 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm tracking-widest"
              />
            </div>

            <button 
              type="submit" 
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm rounded-lg transition-colors shadow-lg shadow-indigo-600/20"
            >
              Consultar estado de cuenta
            </button>
          </form>

          <p className="text-center text-xs text-slate-500">
            ¿No tienes tu PIN? Solicítalo al personal de la institución.
          </p>
        </div>

      </div>
    </div>
  );
}