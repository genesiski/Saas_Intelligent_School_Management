import Link from 'next/link';
import { AlertCircle, Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-100 flex flex-col items-center justify-center p-6 text-center">
      <div className="w-20 h-20 rounded-full bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mb-6 shadow-xl shadow-indigo-500/5">
        <AlertCircle className="w-10 h-10 text-indigo-400" />
      </div>

      <h1 className="text-7xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-cyan-400 mb-2">
        404
      </h1>

      <h2 className="text-2xl font-semibold mb-3 text-slate-200">
        Página no encontrada
      </h2>

      <p className="text-slate-400 max-w-md mb-8 text-sm leading-relaxed">
        La ruta a la que intentas acceder no existe, ha sido movida o no tienes los permisos necesarios dentro del sistema escolar.
      </p>

      <Link
        href="/dashboard"
        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition-all shadow-lg shadow-indigo-600/20 hover:shadow-indigo-500/30"
      >
        <Home className="w-4 h-4" />
        Volver al Dashboard
      </Link>
    </div>
  );
}