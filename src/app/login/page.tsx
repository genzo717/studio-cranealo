"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  AlertCircle,
  Lock,
  Mail,
  ArrowRight,
  User,
  KeyRound,
  CheckCircle2,
  ArrowLeft,
} from "lucide-react";
import { CranealoLogo } from "@/components/CranealoLogo";

function LoginContent() {
  const searchParams = useSearchParams();
  const verifyParam = searchParams.get("verify");

  const [step, setStep] = useState<"EMAIL" | "ONBOARDING">("EMAIL");
  const [email, setEmail] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  const [fromMagicLink, setFromMagicLink] = useState(false);
  const [code, setCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"OPERATIVO" | "FILMMAKER">("OPERATIVO");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // If user arrived via 1-click verification link in their email
  useEffect(() => {
    if (!verifyParam) return;
    fetch("/api/auth/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "INSPECT_TOKEN", verifyToken: verifyParam }),
    })
      .then((r) => r.json())
      .then((json) => {
        if (json.ok && json.email) {
          setEmail(json.email);
          setVerifyToken(verifyParam);
          setCode(json.code || "");
          setFromMagicLink(true);
          setStep("ONBOARDING");
          setNotice(
            `✓ Correo ${json.email} verificado. Completa tu perfil para entrar a Cranealo Studio.`
          );
        } else {
          setError(json.error || "El enlace de verificación expiró.");
        }
      })
      .catch(() => {});
  }, [verifyParam]);

  const handleCheckEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CHECK_EMAIL", email: email.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "No se pudo validar tu correo.");
        return;
      }

      if (json.status === "AUTHENTICATED") {
        window.location.href = json.redirectTo || "/";
        return;
      }

      if (json.status === "NEEDS_ONBOARDING") {
        setVerifyToken(json.verifyToken || "");
        setFromMagicLink(false);
        setStep("ONBOARDING");
        if (json.emailSent) {
          setNotice(
            `Te enviamos un código de 6 dígitos a ${json.email}. Ingrésalo abajo y completa tu perfil.`
          );
        } else {
          setError(
            json.emailError ||
              "No se pudo enviar el correo de verificación todavía."
          );
        }
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "COMPLETE_ONBOARDING",
          verifyToken,
          code: code.trim(),
          name: fullName.trim(),
          role,
          fromMagicLink,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "No se pudo completar tu registro.");
        return;
      }
      window.location.href = json.redirectTo || "/";
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen paper-grain flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-[32px] border border-[#4C2371]/20 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="brand-surface px-8 py-7 text-white space-y-3">
          <CranealoLogo dark subtitle="STUDIO · CONTENIDOS" />
          <div className="pt-2">
            <h1 className="font-display font-extrabold text-2xl leading-tight">
              {step === "EMAIL"
                ? "Acceso al Estudio Interno"
                : "Completa tu Perfil"}
            </h1>
            <p className="text-xs text-white/75 mt-1">
              {step === "EMAIL"
                ? "Ingresa tu correo corporativo para entrar a Cranealo Studio."
                : `Verificando cuenta nueva para ${email}`}
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="p-8 space-y-5">
          <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 text-xs text-[#4C2371]">
            <ShieldCheck className="w-4 h-4 shrink-0 text-[#00D294]" />
            <span>
              Dominios aprobados:{" "}
              <strong>@cranealo.com</strong> y <strong>@cranealo.net</strong>
            </span>
          </div>

          {notice && (
            <div className="p-3.5 rounded-2xl bg-[#00D294]/15 border border-[#00D294]/40 text-[#046C4E] text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {step === "EMAIL" ? (
            <form onSubmit={handleCheckEmail} className="space-y-4">
              <div>
                <label className="font-tech text-[10px] text-[#4E4756] block mb-1.5">
                  CORREO CORPORATIVO
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#4C2371] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu-nombre@cranealo.com"
                    className="w-full rounded-2xl border border-[#4C2371]/25 bg-[#F6F3FA]/50 pl-10 pr-4 py-3 text-sm text-[#080E12] placeholder:text-[#4E4756]/50 focus:outline-none focus:border-[#4C2371]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !email.trim()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] disabled:opacity-50 text-white py-3.5 px-6 text-sm font-bold shadow-md transition-all cursor-pointer"
              >
                <span>{loading ? "Validando..." : "Continuar"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleCompleteOnboarding} className="space-y-4">
              {!fromMagicLink && (
                <div>
                  <label className="font-tech text-[10px] text-[#4E4756] block mb-1.5">
                    CÓDIGO DE VERIFICACIÓN (6 DÍGITOS ENVIADO A TU CORREO)
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#4C2371] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                      placeholder="123456"
                      className="w-full rounded-2xl border border-[#4C2371]/25 bg-[#F6F3FA]/50 pl-10 pr-4 py-3 text-sm font-mono font-bold tracking-[0.25em] text-[#080E12] focus:outline-none focus:border-[#4C2371]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="font-tech text-[10px] text-[#4E4756] block mb-1.5">
                  TU NOMBRE COMPLETO
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#4C2371] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ej. Ana Torres"
                    className="w-full rounded-2xl border border-[#4C2371]/25 bg-[#F6F3FA]/50 pl-10 pr-4 py-3 text-sm text-[#080E12] focus:outline-none focus:border-[#4C2371]"
                  />
                </div>
              </div>

              <div>
                <label className="font-tech text-[10px] text-[#4E4756] block mb-1.5">
                  TU ROL EN EL EQUIPO
                </label>
                <select
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value as "OPERATIVO" | "FILMMAKER")
                  }
                  className="w-full rounded-2xl border border-[#4C2371]/25 bg-[#F6F3FA]/50 px-4 py-3 text-sm font-semibold text-[#080E12] focus:outline-none focus:border-[#4C2371]"
                >
                  <option value="OPERATIVO">Operativo (Gestión y Coordinación)</option>
                  <option value="FILMMAKER">Filmmaker (Producción y Video)</option>
                </select>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep("EMAIL");
                    setError(null);
                    setNotice(null);
                  }}
                  className="inline-flex items-center gap-1 px-4 py-3 rounded-full border border-[#4C2371]/20 text-xs font-semibold text-[#4E4756] hover:bg-[#F6F3FA] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Volver</span>
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] disabled:opacity-50 text-white py-3 px-5 text-sm font-bold shadow-md cursor-pointer"
                >
                  <span>{loading ? "Creando perfil..." : "Entrar a Cranealo Studio"}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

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
