"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

type LandingCtaProps = {
  href: string;
  label: string;
  variant?: "primary" | "secondary";
};

export default function LandingCta({
  href,
  label,
  variant = "primary",
}: LandingCtaProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const styles =
    variant === "primary"
      ? "bg-indigo-500 text-white shadow-lg shadow-indigo-950/40 hover:bg-indigo-400"
      : "border border-white/15 bg-white/[0.04] text-white hover:border-white/30 hover:bg-white/[0.08]";

  return (
    <button
      type="button"
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 disabled:cursor-wait disabled:opacity-70 ${styles}`}
      disabled={isPending}
      aria-busy={isPending}
      onClick={() => startTransition(() => router.push(href))}
    >
      {isPending ? (
        <>
          <svg
            aria-hidden="true"
            className="h-4 w-4 animate-spin"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4Z"
            />
          </svg>
          <span>Abriendo...</span>
        </>
      ) : (
        label
      )}
    </button>
  );
}
