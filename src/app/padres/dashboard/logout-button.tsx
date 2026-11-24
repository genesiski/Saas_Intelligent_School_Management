"use client";

import { logoutParentPortal } from "../actions";

export default function ParentPortalLogoutButton() {
  return (
    <form action={logoutParentPortal}>
      <button
        className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        type="submit"
      >
        Cerrar sesión
      </button>
    </form>
  );
}
