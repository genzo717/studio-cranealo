"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Zap, Plus, ArrowRight, Trash2 } from "lucide-react";

interface Rule {
  id: string;
  key: string;
  name: string;
  description: string;
  triggerType: string;
  triggerLabel: string;
  actionType: string;
  actionLabel: string;
  enabled: boolean;
  runsCount: number;
}

const TRIGGERS = [
  { key: "ASSET_CREATED_VIDEO", label: "Al crear una pieza de Video" },
  { key: "ASSET_CREATED_GRAPHIC", label: "Al crear una pieza Gráfica" },
  { key: "STORYBOARD_READY", label: "Cuando Storyboard IA pasa a Listo" },
  { key: "STAGE_DIRECTION", label: "Al mover tarjeta a Dirección" },
  { key: "STAGE_APPROVED", label: "Cuando el cliente aprueba la pieza" },
];

const ACTIONS = [
  { key: "ASSIGN_ROLE", label: "Asignar automáticamente por Rol" },
  { key: "CREATE_TODO", label: "Crear tarea automática en Checklist" },
  { key: "MOVE_STAGE", label: "Mover tarjeta a la siguiente columna" },
];

export function AutomationsSettingsTab({
  onToast,
}: {
  onToast: (type: "ok" | "err", text: string) => void;
}) {
  const [rules, setRules] = useState<Rule[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [name, setName] = useState("");
  const [triggerType, setTriggerType] = useState("STORYBOARD_READY");
  const [actionType, setActionType] = useState("CREATE_TODO");
  const [actionDetail, setActionDetail] = useState("");

  const loadRules = useCallback(async () => {
    const res = await fetch("/api/automations");
    const json = await res.json();
    setRules(Array.isArray(json) ? json : []);
  }, []);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const toggleRule = async (rule: Rule) => {
    setRules((prev) =>
      prev.map((r) => (r.id === rule.id ? { ...r, enabled: !r.enabled } : r))
    );
    await fetch("/api/automations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rule.id, enabled: !rule.enabled }),
    });
    onToast(
      "ok",
      !rule.enabled
        ? `⚡ Automatización "${rule.name}" activada.`
        : `Automatización "${rule.name}" pausada.`
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const tLabel =
      TRIGGERS.find((t) => t.key === triggerType)?.label || triggerType;
    const aLabel =
      actionDetail.trim() ||
      ACTIONS.find((a) => a.key === actionType)?.label ||
      actionType;

    const config =
      actionType === "ASSIGN_ROLE"
        ? { role: actionDetail || "DIRECTOR_CREATIVO" }
        : actionType === "MOVE_STAGE"
        ? { stage: actionDetail || "CREATIVE_TEAM" }
        : { todoTitle: aLabel };

    const res = await fetch("/api/automations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        description: `Si ocurre "${tLabel}", ejecuta "${aLabel}".`,
        triggerType,
        triggerLabel: tLabel,
        actionType,
        actionLabel: aLabel,
        config,
      }),
    });
    if (res.ok) {
      setName("");
      setActionDetail("");
      setShowNew(false);
      await loadRules();
      onToast("ok", "✓ Nueva automatización creada y activa.");
    }
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/automations?id=${id}`, { method: "DELETE" });
    await loadRules();
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-[28px] border border-[#4C2371]/20 p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FACC15]/30 text-[#080E12] flex items-center justify-center">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display font-bold text-lg text-[#080E12]">
              Automatizaciones Internas (1 Clic)
            </h2>
            <p className="text-xs text-[#4E4756]">
              Reglas simples <strong>“Cuando pasa X → Haz Y”</strong> para ahorrar trabajo repetitivo sin configuraciones complejas.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowNew((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-5 py-2.5 text-xs font-bold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nueva Automatización</span>
        </button>
      </div>

      {/* Quick Create Form */}
      {showNew && (
        <form
          onSubmit={handleCreate}
          className="bg-[#F6F3FA] rounded-[24px] border border-[#4C2371]/25 p-5 space-y-3"
        >
          <div className="font-tech text-[10px] text-[#4C2371]">
            CREAR REGLA RÁPIDA (SI PASA X → ENTONCES Y)
          </div>
          <input
            required
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre corto (ej. Mover a Equipo Creativo cuando termina Storyboard)"
            className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3.5 py-2.5 text-sm"
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={triggerType}
              onChange={(e) => setTriggerType(e.target.value)}
              className="rounded-xl border border-[#4C2371]/20 bg-white px-3 py-2 text-xs font-semibold"
            >
              {TRIGGERS.map((t) => (
                <option key={t.key} value={t.key}>
                  CUANDO: {t.label}
                </option>
              ))}
            </select>
            <select
              value={actionType}
              onChange={(e) => setActionType(e.target.value)}
              className="rounded-xl border border-[#4C2371]/20 bg-white px-3 py-2 text-xs font-semibold"
            >
              {ACTIONS.map((a) => (
                <option key={a.key} value={a.key}>
                  HACER: {a.label}
                </option>
              ))}
            </select>
            {actionType === "ASSIGN_ROLE" ? (
              <select
                value={actionDetail || "OPERATIVO"}
                onChange={(e) => setActionDetail(e.target.value)}
                className="rounded-xl border border-[#4C2371]/20 bg-white px-3 py-2 text-xs"
              >
                <option value="ADMIN">Admin</option>
                <option value="OPERATIVO">Operativo</option>
                <option value="FILMMAKER">Filmmaker</option>
                <option value="CLIENTE">Cliente</option>
              </select>
            ) : actionType === "MOVE_STAGE" ? (
              <select
                value={actionDetail || "CREATIVE_TEAM"}
                onChange={(e) => setActionDetail(e.target.value)}
                className="rounded-xl border border-[#4C2371]/20 bg-white px-3 py-2 text-xs"
              >
                <option value="CREATIVE_TEAM">Equipo Creativo</option>
                <option value="DIRECTION">Dirección</option>
                <option value="CLIENT_REVIEW">Revisión Cliente</option>
              </select>
            ) : (
              <input
                type="text"
                value={actionDetail}
                onChange={(e) => setActionDetail(e.target.value)}
                placeholder="Título de la tarea a crear..."
                className="rounded-xl border border-[#4C2371]/20 bg-white px-3 py-2 text-xs"
              />
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNew(false)}
              className="px-4 py-1.5 rounded-full text-xs text-[#4E4756] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#080E12] text-white px-5 py-1.5 text-xs font-bold cursor-pointer"
            >
              Guardar Regla
            </button>
          </div>
        </form>
      )}

      {/* Rules List */}
      <div className="space-y-3">
        {rules.map((r) => (
          <div
            key={r.id}
            className={`p-5 rounded-[24px] border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              r.enabled
                ? "bg-white border-[#4C2371]/20 shadow-sm"
                : "bg-white/60 border-[#4C2371]/10 opacity-70"
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display font-bold text-base text-[#080E12]">
                  {r.name}
                </h3>
                {r.runsCount > 0 && (
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#00D294]/15 text-[#046C4E] font-bold">
                    Ejecutada {r.runsCount}x
                  </span>
                )}
              </div>
              <p className="text-xs text-[#4E4756]">{r.description}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-medium">
                <span className="px-2.5 py-1 rounded-full bg-[#F6F3FA] text-[#4C2371] border border-[#4C2371]/15">
                  ⚡ {r.triggerLabel}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#4E4756]" />
                <span className="px-2.5 py-1 rounded-full bg-[#080E12] text-[#FACC15]">
                  ✓ {r.actionLabel}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => toggleRule(r)}
                className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer ${
                  r.enabled ? "bg-[#00D294]" : "bg-gray-300"
                }`}
              >
                <span
                  className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${
                    r.enabled ? "left-6" : "left-1"
                  }`}
                />
              </button>
              {r.key.startsWith("custom_") && (
                <button
                  type="button"
                  onClick={() => handleDelete(r.id)}
                  className="p-1.5 text-red-500 hover:bg-red-50 rounded-full cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
