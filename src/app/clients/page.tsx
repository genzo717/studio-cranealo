"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Building2,
  FolderOpen,
  Sparkles,
  Plus,
  Save,
  Trash2,
  ExternalLink,
  CheckCircle2,
  Mail,
  Phone,
  X,
  BarChart3,
  RefreshCw,
  Globe,
} from "lucide-react";
import { StudioNavbar } from "@/components/StudioNavbar";
import {
  DriveFolderPickerModal,
  SelectedDriveFolder,
} from "@/components/DriveFolderPickerModal";

interface ClientProfile {
  id: string;
  name: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  brandColor: string;
  logoUrl?: string;
  driveFolderId: string;
  driveFolderName: string;
  driveFolderUrl: string;
  industry?: string;
  monthlyPieceCount?: number;
  defaultCadence?: string;
  pieceMix?: string;
  pieceQuantities?: string;
  metricoolBlogId?: string;
  metricoolBrand?: string;
  strategicFocus?: string;
  brandManualUrl?: string;
  websiteUrl?: string;
  websiteContext?: string;
  brandContext: string;
  brandGuidelines: string;
  _count?: { assets: number; inboundMessages: number };
}

interface DriveFolder {
  id: string;
  name: string;
  webViewLink: string;
}

export default function ClientsPage() {
  const [clients, setClients] = useState<ClientProfile[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [driveConnected, setDriveConnected] = useState(false);
  const [saving, setSaving] = useState(false);
  const [analyzingDrive, setAnalyzingDrive] = useState(false);
  const [driveAnalysisInfo, setDriveAnalysisInfo] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [showDrivePicker, setShowDrivePicker] = useState(false);

  // Metricool per-client state
  const [mcConnected, setMcConnected] = useState(false);
  const [mcBrands, setMcBrands] = useState<Array<{ blogId: string; label: string }>>([]);
  const [loadingMcBrands, setLoadingMcBrands] = useState(false);
  const [syncingMc, setSyncingMc] = useState(false);
  const [mcSyncInfo, setMcSyncInfo] = useState<string | null>(null);
  const [analyzingWeb, setAnalyzingWeb] = useState(false);
  const [webInfo, setWebInfo] = useState<string | null>(null);

  // Edit form
  const [form, setForm] = useState<Partial<ClientProfile>>({});

  // New client modal form
  const [newName, setNewName] = useState("");
  const [newContact, setNewContact] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newContext, setNewContext] = useState("");

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadClients = useCallback(async () => {
    const [pRes, fRes, iRes] = await Promise.all([
      fetch("/api/projects", { cache: "no-store" }),
      fetch("/api/integrations/google/folders", { cache: "no-store" }),
      fetch("/api/integrations", { cache: "no-store" }),
    ]);
    const pData: ClientProfile[] = await pRes.json();
    const fData = await fRes.json();
    const iData = await iRes.json();

    setClients(pData);
    setDriveConnected(Boolean(fData.connected));
    setFolders(fData.folders || []);
    const hasMc = Boolean(iData?.metricool?.enabled);
    setMcConnected(hasMc);

    if (hasMc) {
      setLoadingMcBrands(true);
      fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "TEST_METRICOOL" }),
      })
        .then((r) => r.json())
        .then((j) => {
          if (j?.ok && Array.isArray(j.brands)) {
            setMcBrands(j.brands);
          }
        })
        .catch(() => {})
        .finally(() => setLoadingMcBrands(false));
    }

    if (pData.length > 0) {
      setSelectedId((prev) => {
        const chosen = pData.find((c) => c.id === prev) || pData[0];
        setForm(chosen);
        return chosen.id;
      });
    }
  }, []);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  const handleSelect = (c: ClientProfile) => {
    setSelectedId(c.id);
    setForm(c);
    setDriveAnalysisInfo(null);
    setMcSyncInfo(null);
    setWebInfo(null);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${selectedId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        notify("✓ Perfil del cliente, contexto IA y carpeta Drive guardados.");
        await loadClients();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName.trim(),
        clientName: newContact.trim() || "Contacto Principal",
        clientEmail: newEmail.trim() || "contacto@cliente.com",
        clientPhone: newPhone.trim() || "+507 6000 0000",
        brandContext: newContext.trim(),
      }),
    });
    if (res.ok) {
      const created: ClientProfile = await res.json();
      setNewName("");
      setNewContact("");
      setNewEmail("");
      setNewPhone("");
      setNewContext("");
      setShowNew(false);
      await loadClients();
      setSelectedId(created.id);
      setForm(created);
      notify(`✓ Cliente "${created.name}" creado.`);
    }
  };

  const handleDeleteClient = async () => {
    if (!selectedId) return;
    if (!confirm("¿Seguro que deseas eliminar este cliente y sus piezas?")) return;
    await fetch(`/api/projects/${selectedId}`, { method: "DELETE" });
    setSelectedId("");
    await loadClients();
    notify("Cliente eliminado.");
  };

  return (
    <div className="min-h-screen flex flex-col">
      <StudioNavbar />

      <section className="paper-grain border-b border-[#4C2371]/15">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="font-tech text-[10px] text-[#4C2371] block mb-1">
              • PERFILES DE CLIENTE · DRIVE &amp; CONTEXTO PARA IA
            </span>
            <h1 className="font-display font-extrabold text-3xl text-[#080E12]">
              Perfiles de{" "}
              <span className="font-editorial text-[#7E4CA5]">Clientes.</span>
            </h1>
            <p className="text-sm text-[#4E4756] mt-1 max-w-2xl">
              Conecta la carpeta de <strong>Google Drive</strong> de cada cliente y define su{" "}
              <strong>contexto estratégico</strong> para que la IA redacte guiones, storyboards y parrillas mixtas 100% alineadas a su marca.
            </p>
          </div>

          <button
            onClick={() => setShowNew(true)}
            className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-5 py-2.5 text-sm font-bold cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo Cliente</span>
          </button>
        </div>
      </section>

      {toast && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="p-3.5 rounded-2xl bg-[#080E12] text-white border border-[#00D294] flex items-center gap-2 text-sm font-medium">
            <CheckCircle2 className="w-4 h-4 text-[#00D294]" />
            <span>{toast}</span>
          </div>
        </div>
      )}

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Client List */}
        <div className="lg:col-span-4 space-y-2.5">
          {clients.map((c) => {
            const active = c.id === selectedId;
            return (
              <button
                key={c.id}
                onClick={() => handleSelect(c)}
                className={`w-full text-left p-4 rounded-[22px] border transition-all cursor-pointer ${
                  active
                    ? "bg-[#4C2371] text-white border-[#4C2371] shadow-md"
                    : "bg-white text-[#080E12] border-[#4C2371]/15 hover:border-[#4C2371]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-white/40"
                      style={{ backgroundColor: c.brandColor }}
                    />
                    <span className="font-display font-bold text-sm truncate">
                      {c.name}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-[10px] px-2 py-0.5 rounded-full ${
                      active
                        ? "bg-white/15 text-[#FACC15]"
                        : "bg-[#F6F3FA] text-[#4C2371]"
                    }`}
                  >
                    {c._count?.assets ?? 0} piezas
                  </span>
                </div>
                <div
                  className={`text-xs mt-1 truncate ${
                    active ? "text-white/80" : "text-[#4E4756]"
                  }`}
                >
                  {c.clientName}
                </div>
                <div
                  className={`text-[10px] font-mono mt-2 truncate ${
                    active ? "text-[#C07EFF]" : "text-[#7E4CA5]"
                  }`}
                >
                  {c.driveFolderName || "Sin carpeta Drive asignada"}
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Selected Client Profile Editor */}
        <div className="lg:col-span-8">
          {selectedId ? (
            <form
              onSubmit={handleSaveProfile}
              className="bg-white rounded-[28px] border border-[#4C2371]/20 p-6 space-y-5 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#4C2371]/10 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/20 text-[#4C2371] flex items-center justify-center overflow-hidden shrink-0">
                    {form.logoUrl ? (
                      <img
                        src={
                          form.logoUrl.startsWith("/uploads/")
                            ? form.logoUrl.replace("/uploads/", "/api/uploads/")
                            : form.logoUrl
                        }
                        alt={form.name || "Logo cliente"}
                        className="w-full h-full object-contain p-1.5 bg-white"
                      />
                    ) : (
                      <Building2 className="w-6 h-6" />
                    )}
                  </div>
                  <div>
                    <h2 className="font-display font-extrabold text-xl text-[#080E12]">
                      {form.name}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5">
                      <span className="font-tech text-[9px] text-[#4E4756]">
                        PERFIL DE MARCA · DRIVE · CONTEXTO IA
                      </span>
                      <label className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F6F3FA] hover:bg-[#4C2371] text-[#4C2371] hover:text-white border border-[#4C2371]/20 text-[10px] font-bold cursor-pointer transition-colors">
                        <span>{form.logoUrl ? "Cambiar logo" : "+ Subir logo del cliente"}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f || !selectedId) return;
                            const fd = new FormData();
                            fd.append("file", f);
                            const res = await fetch(`/api/projects/${selectedId}/logo`, {
                              method: "POST",
                              body: fd,
                            });
                            const json = await res.json();
                            if (res.ok && json.logoUrl) {
                              setForm((prev) => ({ ...prev, logoUrl: json.logoUrl }));
                              notify("✓ Logo del cliente guardado (saldrá en todos sus exportables).");
                              await loadClients();
                            }
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDeleteClient}
                  className="p-2 rounded-full text-red-500 hover:bg-red-50 cursor-pointer"
                  title="Eliminar cliente"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Contact Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                    NOMBRE DE LA MARCA / CLIENTE
                  </label>
                  <input
                    type="text"
                    value={form.name || ""}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-xl border border-[#4C2371]/20 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                    CONTACTO PRINCIPAL
                  </label>
                  <input
                    type="text"
                    value={form.clientName || ""}
                    onChange={(e) =>
                      setForm({ ...form, clientName: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#4C2371]/20 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="font-tech text-[9px] text-[#4E4756] flex items-center gap-1 mb-1">
                    <Mail className="w-3 h-3" /> EMAIL (PARA APROBACIÓN 1-CLIC)
                  </label>
                  <input
                    type="email"
                    value={form.clientEmail || ""}
                    onChange={(e) =>
                      setForm({ ...form, clientEmail: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#4C2371]/20 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="font-tech text-[9px] text-[#4E4756] flex items-center gap-1 mb-1">
                    <Phone className="w-3 h-3" /> WHATSAPP
                  </label>
                  <input
                    type="text"
                    value={form.clientPhone || ""}
                    onChange={(e) =>
                      setForm({ ...form, clientPhone: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#4C2371]/20 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Google Drive Folder Connection */}
              <div className="p-4 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-[#4C2371]" />
                    <span className="font-tech text-[10px] text-[#4C2371] font-bold">
                      CARPETA DE GOOGLE DRIVE DEL CLIENTE
                    </span>
                  </div>
                  {form.driveFolderUrl && (
                    <a
                      href={form.driveFolderUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#4C2371] hover:underline"
                    >
                      Abrir en Drive <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                {driveConnected ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl border border-[#4C2371]/20 px-3.5 py-2.5">
                      <span className="text-xs font-mono text-[#080E12] truncate">
                        {form.driveFolderId
                          ? `✓ ${form.driveFolderName || form.driveFolderId}`
                          : "Sin carpeta de Drive seleccionada"}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setShowDrivePicker(true)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#4C2371]/25 hover:border-[#4C2371] text-[#4C2371] px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>
                            {form.driveFolderId
                              ? "Cambiar carpeta..."
                              : "Explorar Drive / Pegar URL"}
                          </span>
                        </button>

                        {form.driveFolderId && (
                          <button
                            type="button"
                            disabled={analyzingDrive}
                            onClick={async () => {
                              setAnalyzingDrive(true);
                              setDriveAnalysisInfo(null);
                              try {
                                const res = await fetch(
                                  `/api/projects/${selectedId}/analyze-drive`,
                                  {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                      driveFolderId: form.driveFolderId,
                                    }),
                                  }
                                );
                                const json = await res.json();
                                if (!res.ok || !json.ok) {
                                  setDriveAnalysisInfo(
                                    `Error: ${json.error || "No se pudo analizar Drive."}`
                                  );
                                  return;
                                }
                                setForm(json.project);
                                setDriveAnalysisInfo(
                                  `✓ IA analizó ${json.totalFilesScanned} elementos y leyó ${json.excerptsReadCount} documento(s) reales (${(
                                    json.analyzedFiles || []
                                  )
                                    .slice(0, 3)
                                    .join(", ")}) para enriquecer el perfil.`
                                );
                                await loadClients();
                              } finally {
                                setAnalyzingDrive(false);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#080E12] hover:bg-[#4C2371] disabled:opacity-50 text-[#FACC15] hover:text-white px-4 py-1.5 text-xs font-bold cursor-pointer shadow-xs transition-colors"
                          >
                            <Sparkles
                              className={`w-3.5 h-3.5 ${
                                analyzingDrive ? "animate-spin" : ""
                              }`}
                            />
                            <span>
                              {analyzingDrive
                                ? "Analizando Drive con IA..."
                                : "Obtener Contexto con IA desde Drive"}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {driveAnalysisInfo && (
                      <div
                        className={`p-2.5 rounded-xl text-xs ${
                          driveAnalysisInfo.startsWith("Error:")
                            ? "bg-red-50 border border-red-200 text-red-800"
                            : "bg-[#00D294]/15 border border-[#00D294]/40 text-[#046C4E]"
                        }`}
                      >
                        {driveAnalysisInfo}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4E4756]">
                    <span>
                      Conecta tu cuenta de Google Workspace para vincular la carpeta real de Drive de este cliente.
                    </span>
                    <Link
                      href="/settings"
                      className="rounded-full bg-[#4C2371] text-white px-3.5 py-1.5 text-xs font-bold"
                    >
                      Conectar Google →
                    </Link>
                  </div>
                )}
              </div>

              {/* Metricool Account Connection (Per Client) */}
              <div className="p-4 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#4C2371]" />
                    <span className="font-tech text-[10px] text-[#4C2371] font-bold">
                      CUENTA DE METRICOOL DEL CLIENTE (STATS DEL MES ANTERIOR + PROGRAMACIÓN)
                    </span>
                  </div>
                  {form.metricoolBlogId && (
                    <button
                      type="button"
                      disabled={syncingMc}
                      onClick={async () => {
                        if (!selectedId) return;
                        setSyncingMc(true);
                        setMcSyncInfo(null);
                        try {
                          const res = await fetch(
                            `/api/projects/${selectedId}/metricool-sync`,
                            { method: "POST" }
                          );
                          const json = await res.json();
                          if (json.ok) {
                            setMcSyncInfo(
                              `✓ Sincronizado ${json.monthLabel}: ${json.totalPosts} publicación(es) analizadas para mejorar ideas IA.`
                            );
                          } else {
                            setMcSyncInfo(`Error: ${json.error || "No se pudo sincronizar."}`);
                          }
                        } finally {
                          setSyncingMc(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#080E12] hover:bg-[#4C2371] text-[#FACC15] hover:text-white px-3 py-1 text-[11px] font-bold cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${syncingMc ? "animate-spin" : ""}`} />
                      <span>
                        {syncingMc ? "Sincronizando..." : "Sincronizar mes anterior"}
                      </span>
                    </button>
                  )}
                </div>

                {mcConnected ? (
                  <div className="space-y-2">
                    <select
                      value={form.metricoolBlogId || ""}
                      onChange={async (e) => {
                        const blogId = e.target.value;
                        const brand = mcBrands.find((b) => b.blogId === blogId);
                        const nextBrand = brand?.label || "";
                        setForm((prev) => ({
                          ...prev,
                          metricoolBlogId: blogId,
                          metricoolBrand: nextBrand,
                        }));
                        setMcSyncInfo(null);
                        if (selectedId) {
                          await fetch(`/api/projects/${selectedId}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              metricoolBlogId: blogId,
                              metricoolBrand: nextBrand,
                            }),
                          });
                          notify(
                            blogId
                              ? `✓ Metricool (${nextBrand}) vinculado al cliente.`
                              : "Marca de Metricool desvinculada."
                          );
                        }
                      }}
                      className="w-full rounded-xl border border-[#4C2371]/25 bg-white px-3 py-2 text-xs font-medium"
                    >
                      <option value="">
                        {loadingMcBrands
                          ? "Cargando marcas de Metricool..."
                          : "Seleccionar marca de Metricool para este cliente..."}
                      </option>
                      {mcBrands.map((b) => (
                        <option key={b.blogId} value={b.blogId}>
                          {b.label} (ID {b.blogId})
                        </option>
                      ))}
                    </select>
                    {mcSyncInfo && (
                      <div
                        className={`p-2.5 rounded-xl text-xs ${
                          mcSyncInfo.startsWith("Error:")
                            ? "bg-red-50 border border-red-200 text-red-800"
                            : "bg-[#00D294]/15 border border-[#00D294]/40 text-[#046C4E]"
                        }`}
                      >
                        {mcSyncInfo}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4E4756]">
                    <span>
                      Conecta tu Token API de Metricool en Integraciones para vincular esta marca y jalar sus stats del mes anterior.
                    </span>
                    <Link
                      href="/settings"
                      className="rounded-full bg-[#4C2371] text-white px-3.5 py-1.5 text-xs font-bold"
                    >
                      Conectar Metricool →
                    </Link>
                  </div>
                )}
              </div>

              {/* Structured Retainer & Content Plan Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                    RUBRO / INDUSTRIA
                  </label>
                  <input
                    type="text"
                    value={form.industry || ""}
                    onChange={(e) => setForm({ ...form, industry: e.target.value })}
                    placeholder="Ej. Salud, Remodelaciones, SaaS..."
                    className="w-full rounded-xl border border-[#4C2371]/20 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                    FRECUENCIA DE ENTREGA
                  </label>
                  <select
                    value={form.defaultCadence || "MENSUAL"}
                    onChange={(e) =>
                      setForm({ ...form, defaultCadence: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="MENSUAL">Mensual (30 días)</option>
                    <option value="BISEMANAL">Bisemanal (15 días)</option>
                    <option value="SEMANAL">Semanal (7 días)</option>
                  </select>
                </div>
                <div>
                  <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                    CANTIDAD DE CONTENIDOS
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={form.monthlyPieceCount ?? 12}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        monthlyPieceCount: Number(e.target.value) || 12,
                      })
                    }
                    className="w-full rounded-xl border border-[#4C2371]/20 px-3 py-2 text-xs font-mono font-bold"
                  />
                </div>
              </div>

              {/* Tipos de piezas (solo tipos, sin cantidades) */}
              <div className="space-y-2">
                <label className="font-tech text-[9px] text-[#4E4756] block">
                  TIPOS DE PIEZAS QUE MANEJA ESTE CLIENTE
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Reels / Videos",
                    "Carruseles",
                    "Posts Estáticos",
                    "Historias",
                    "LinkedIn",
                    "TikTok",
                  ].map((typeLabel) => {
                    const selectedList = (form.pieceMix || "")
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean);
                    const active = selectedList.some(
                      (s) => s.toLowerCase() === typeLabel.toLowerCase()
                    );
                    return (
                      <button
                        key={typeLabel}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? selectedList.filter(
                                (s) => s.toLowerCase() !== typeLabel.toLowerCase()
                              )
                            : [...selectedList, typeLabel];
                          setForm({ ...form, pieceMix: next.join(", ") });
                        }}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-all ${
                          active
                            ? "bg-[#4C2371] text-white border-[#4C2371] shadow-xs"
                            : "bg-white text-[#4E4756] border-[#4C2371]/20 hover:border-[#4C2371]"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {typeLabel}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={form.pieceMix || ""}
                  onChange={(e) => setForm({ ...form, pieceMix: e.target.value })}
                  placeholder="Ej. Reels / Videos, Carruseles, Posts Estáticos, Historias"
                  className="w-full rounded-xl border border-[#4C2371]/20 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                    CANTIDADES EXACTAS POR TIPO / PERIODO (OPCIONAL)
                  </label>
                  <input
                    type="text"
                    value={form.pieceQuantities || ""}
                    onChange={(e) =>
                      setForm({ ...form, pieceQuantities: e.target.value })
                    }
                    placeholder="Opcional: ej. 4 Reels, 4 Carruseles, 4 Estáticos al mes"
                    className="w-full rounded-xl border border-[#4C2371]/20 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                    MANUAL DE MARCA / BRANDBOOK (URL)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="url"
                      value={form.brandManualUrl || ""}
                      onChange={(e) =>
                        setForm({ ...form, brandManualUrl: e.target.value })
                      }
                      placeholder="https://drive.google.com/file/d/..."
                      className="flex-1 rounded-xl border border-[#4C2371]/20 px-3 py-2 text-xs font-mono"
                    />
                    {form.brandManualUrl && (
                      <a
                        href={form.brandManualUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-xl border border-[#4C2371]/20 text-[#4C2371] hover:bg-[#F6F3FA]"
                        title="Abrir Manual de Marca"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {/* Sitio Web Oficial del Cliente (consultado por la IA) */}
              <div className="p-4 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[#4C2371]" />
                    <span className="font-tech text-[10px] text-[#4C2371] font-bold">
                      SITIO WEB DEL CLIENTE (LA IA LO CONSULTA PARA ENRIQUECER CONTENIDOS)
                    </span>
                  </div>
                  {form.websiteUrl && (
                    <a
                      href={
                        form.websiteUrl.startsWith("http")
                          ? form.websiteUrl
                          : `https://${form.websiteUrl}`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#4C2371] hover:underline"
                    >
                      Abrir web <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="url"
                    value={form.websiteUrl || ""}
                    onChange={(e) =>
                      setForm({ ...form, websiteUrl: e.target.value })
                    }
                    placeholder="https://www.cliente.com"
                    className="flex-1 min-w-[220px] rounded-xl border border-[#4C2371]/25 bg-white px-3 py-2 text-xs font-mono"
                  />
                  <button
                    type="button"
                    disabled={analyzingWeb || !form.websiteUrl?.trim()}
                    onClick={async () => {
                      if (!selectedId || !form.websiteUrl?.trim()) return;
                      setAnalyzingWeb(true);
                      setWebInfo(null);
                      try {
                        const res = await fetch(
                          `/api/projects/${selectedId}/analyze-website`,
                          {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              websiteUrl: form.websiteUrl,
                            }),
                          }
                        );
                        const json = await res.json();
                        if (res.ok && json.ok) {
                          setForm((prev) => ({
                            ...prev,
                            websiteUrl: json.project?.websiteUrl || prev.websiteUrl,
                            websiteContext: json.websiteContext || "",
                          }));
                          setWebInfo(
                            `✓ Web consultada (${json.pagesRead || 1} página(s) leídas: "${
                              json.title || form.websiteUrl
                            }"). La IA usará esta información automáticamente.`
                          );
                          await loadClients();
                        } else {
                          setWebInfo(
                            `Error: ${json.error || "No se pudo consultar la web."}`
                          );
                        }
                      } finally {
                        setAnalyzingWeb(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#080E12] hover:bg-[#4C2371] disabled:opacity-50 text-[#FACC15] hover:text-white px-4 py-2 text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Sparkles
                      className={`w-3.5 h-3.5 ${
                        analyzingWeb ? "animate-spin" : ""
                      }`}
                    />
                    <span>
                      {analyzingWeb ? "Consultando web..." : "Consultar Web con IA"}
                    </span>
                  </button>
                </div>

                {webInfo && (
                  <div
                    className={`p-2.5 rounded-xl text-xs ${
                      webInfo.startsWith("Error:")
                        ? "bg-red-50 border border-red-200 text-red-800"
                        : "bg-[#00D294]/15 border border-[#00D294]/40 text-[#046C4E]"
                    }`}
                  >
                    {webInfo}
                  </div>
                )}

                {form.websiteContext && (
                  <div>
                    <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                      RESUMEN EXTRAÍDO DE LA WEB (EDITABLE)
                    </label>
                    <textarea
                      rows={3}
                      value={form.websiteContext}
                      onChange={(e) =>
                        setForm({ ...form, websiteContext: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#4C2371]/15 bg-white p-2.5 text-[11px] leading-relaxed text-[#4E4756]"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                  ENFOQUE ESTRATÉGICO &amp; OBJETIVOS
                </label>
                <input
                  type="text"
                  value={form.strategicFocus || ""}
                  onChange={(e) =>
                    setForm({ ...form, strategicFocus: e.target.value })
                  }
                  placeholder="Ej. Generación de leads B2B por WhatsApp, autoridad técnica y casos de éxito"
                  className="w-full rounded-xl border border-[#4C2371]/20 px-3 py-2 text-xs"
                />
              </div>

              {/* AI Strategic Context */}
              <div className="space-y-3">
                <div>
                  <label className="font-tech text-[10px] text-[#4C2371] flex items-center gap-1.5 mb-1">
                    <Sparkles className="w-3.5 h-3.5 text-[#7E4CA5]" />
                    CONTEXTO ESTRATÉGICO DEL CLIENTE (LA IA LO LEE SIEMPRE)
                  </label>
                  <textarea
                    rows={4}
                    value={form.brandContext || ""}
                    onChange={(e) =>
                      setForm({ ...form, brandContext: e.target.value })
                    }
                    placeholder="¿Qué vende el cliente? ¿Quién es su público ideal? ¿Cuál es su tono de voz, diferenciales, países donde opera y objetivos comerciales?"
                    className="w-full rounded-2xl border border-[#4C2371]/20 bg-[#F6F3FA]/40 p-3.5 text-xs leading-relaxed focus:outline-none focus:border-[#4C2371]"
                  />
                </div>

                <div>
                  <label className="font-tech text-[10px] text-[#080E12] block mb-1">
                    REGLAS DE MARCA &amp; FEEDBACK HISTÓRICO A RESPETAR
                  </label>
                  <textarea
                    rows={3}
                    value={form.brandGuidelines || ""}
                    onChange={(e) =>
                      setForm({ ...form, brandGuidelines: e.target.value })
                    }
                    placeholder="Ej. Tipografía Montserrat, títulos abajo sin recuadro azul, no mostrar sangre en IG, incluir logo fijo en videos..."
                    className="w-full rounded-2xl border border-[#4C2371]/20 bg-[#FBF9F4] p-3.5 text-xs leading-relaxed focus:outline-none focus:border-[#4C2371]"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-6 py-2.5 text-sm font-bold cursor-pointer shadow-sm"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? "Guardando..." : "Guardar Perfil del Cliente"}</span>
                </button>
              </div>
            </form>
          ) : null}
        </div>
      </main>

      {/* New Client Modal */}
      {showNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080E12]/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg paper-grain rounded-[28px] border border-[#4C2371]/20 shadow-2xl overflow-hidden">
            <div className="brand-surface px-6 py-5 text-white flex items-center justify-between">
              <h3 className="font-display font-extrabold text-xl">
                Nuevo Perfil de Cliente
              </h3>
              <button
                onClick={() => setShowNew(false)}
                className="p-2 rounded-full bg-white/10 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateClient} className="p-6 space-y-3.5">
              <input
                required
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nombre de la empresa / marca (ej. PROMED)"
                className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                value={newContact}
                onChange={(e) => setNewContact(e.target.value)}
                placeholder="Nombre del contacto principal"
                className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3.5 py-2.5 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="correo@cliente.com"
                  className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+507 6000 0000"
                  className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3.5 py-2.5 text-sm"
                />
              </div>
              <textarea
                rows={3}
                value={newContext}
                onChange={(e) => setNewContext(e.target.value)}
                placeholder="Contexto inicial para la IA: qué vende, tono de voz, público objetivo..."
                className="w-full rounded-xl border border-[#4C2371]/20 bg-white p-3 text-xs"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNew(false)}
                  className="px-4 py-2 rounded-full text-xs text-[#4E4756] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-[#4C2371] text-white px-6 py-2 text-xs font-bold cursor-pointer"
                >
                  Crear Cliente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {showDrivePicker && (
        <DriveFolderPickerModal
          clientName={form.name || "Cliente"}
          initialSelectedId={form.driveFolderId || ""}
          onClose={() => setShowDrivePicker(false)}
          onSelect={(folder: SelectedDriveFolder) => {
            setForm({
              ...form,
              driveFolderId: folder.id,
              driveFolderName: `Google Drive / ${folder.name}`,
              driveFolderUrl: folder.webViewLink,
            });
            setShowDrivePicker(false);
          }}
        />
      )}
    </div>
  );
}
