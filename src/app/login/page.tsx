"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ShieldCheck, AlertCircle, Lock } from "lucide-react";
import { CranealoLogo } from "@/components/CranealoLogo";

function LoginContent() {
  const searchParams = useSearchParams();
  const error = searchParams.get("error");
  const rejectedEmail = searchParams.get("email");

  const errorMessage =
    error === "domain_not_allowed"
      ? `La cuenta "${rejectedEmail || ""}" no está autorizada. Solo se permite acceso con correos corporativos @cranealo.com o @cranealo.net.`
      : error === "missing_google_oauth"
      ? "Falta configurar GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en las variables de entorno."
      : error
      ? `No se pudo iniciar sesión (${error}). Intenta nuevamente.`
      : null;

  return (
    <div className="min-h-screen paper-grain flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-[32px] border border-[#4C2371]/20 shadow-2xl overflow-hidden">
        <div className="brand-surface px-8 py-7 text-white space-y-3">
          <CranealoLogo dark subtitle="STUDIO · CONTENIDOS" />
          <div className="pt-2">
            <h1 className="font-display font-extrabold text-2xl leading-tight">
              Acceso al Estudio Interno
            </h1>
            <p className="text-xs text-white/75 mt-1">
              Plataforma de producción, storyboards IA y aprobación creativa.
            </p>
          </div>
        </div>

        <div className="p-8 space-y-5">
          <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 text-xs text-[#4C2371]">
            <ShieldCheck className="w-4 h-4 shrink-0 text-[#00D294]" />
            <span>
              Acceso exclusivo para correos{" "}
              <strong>@cranealo.com</strong> y <strong>@cranealo.net</strong>.
            </span>
          </div>

          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <a
            href="/api/auth/google"
            className="w-full inline-flex items-center justify-center gap-3 rounded-full bg-[#080E12] hover:bg-[#4C2371] text-white py-3.5 px-6 text-sm font-bold shadow-md transition-all"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.55-5.17 3.55-8.65z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.27a12 12 0 0 0 0 10.8l4.01-3.1z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.6l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75z"
              />
            </svg>
            <span>Iniciar sesión con Google Corporativo</span>
          </a>

          <div className="pt-2 border-t border-[#4C2371]/10 flex items-center justify-center gap-1.5 text-[11px] text-[#4E4756]">
            <Lock className="w-3 h-3 text-[#4C2371]" />
            <span>
              Los clientes revisan sus piezas por enlace Zero-Login sin iniciar sesión.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen paper-grain flex items-center justify-center text-sm text-[#4C2371]">
          Cargando...
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
