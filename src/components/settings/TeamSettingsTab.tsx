"use client";

import React, { useEffect, useState, useCallback } from "react";
import { UserPlus, Trash2, Users, Mail, Link2, Check, Shield } from "lucide-react";
import { ROLE_PERMISSIONS, AppRoleKey } from "@/lib/role-session";

interface Member {
  id: string;
  name: string;
  email: string;
  role: string;
  roleLabel: string;
  avatarColor: string;
  initials: string;
  active: boolean;
  _count: { assignments: number };
}

interface RoleDef {
  key: string;
  label: string;
  color: string;
}

export function TeamSettingsTab({
  onToast,
}: {
  onToast: (type: "ok" | "err", text: string) => void;
}) {
  const [members, setMembers] = useState<Member[]>([]);
  const [roles, setRoles] = useState<RoleDef[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("OPERATIVO");
  const [adding, setAdding] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadTeam = useCallback(async () => {
    const res = await fetch("/api/team", { cache: "no-store" });
    const json = await res.json();
    setMembers(json.members || []);
    setRoles(json.roles || []);
  }, []);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    setAdding(true);
    try {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), role }),
      });
      const data = await res.json();
      if (res.ok) {
        setName("");
        setEmail("");
        if (data.inviteSent) {
          onToast(
            "ok",
            `✓ ${data.name} agregado como ${data.roleLabel} e invitación enviada desde ${data.inviteFrom || "tu Gmail"}.`
          );
        } else {
          onToast(
            "ok",
            `✓ ${data.name} agregado como ${data.roleLabel}. (${
              data.inviteError || "Conecta Gmail para envío automático; puedes copiar su enlace directo."
            })`
          );
        }
        await loadTeam();
      } else {
        onToast("err", data.error || "Error agregando miembro");
      }
    } finally {
      setAdding(false);
    }
  };

  const handleResendInvite = async (m: Member) => {
    setSendingId(m.id);
    try {
      const res = await fetch("/api/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RESEND_INVITE", id: m.id }),
      });
      const json = await res.json();
      if (json.inviteSent) {
        onToast(
          "ok",
          `✓ Invitación enviada por correo a ${m.email} desde ${json.inviteFrom || "tu Gmail"}.`
        );
      } else {
        onToast(
          "err",
          json.inviteError ||
            "No se pudo enviar el correo. Verifica que Google Workspace esté conectado."
        );
      }
    } finally {
      setSendingId(null);
    }
  };

  const handleCopyInviteLink = (m: Member) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const url = `${origin}/?member=${encodeURIComponent(m.id)}&role=${encodeURIComponent(
      m.role
    )}&name=${encodeURIComponent(m.name)}`;
    navigator.clipboard.writeText(url);
    setCopiedId(m.id);
    setTimeout(() => setCopiedId(null), 2000);
    onToast("ok", `✓ Enlace de acceso directo para ${m.name} (${m.roleLabel}) copiado.`);
  };

  const handleRoleChange = async (id: string, newRole: string) => {
    await fetch("/api/team", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, role: newRole }),
    });
    await loadTeam();
    onToast("ok", "Rol actualizado.");
  };

  const handleDelete = async (id: string, memberName: string) => {
    await fetch(`/api/team?id=${id}`, { method: "DELETE" });
    await loadTeam();
    onToast("ok", `${memberName} removido del equipo.`);
  };

  return (
    <div className="space-y-6">
      {/* Add Member & Send Invite Form */}
      <form
        onSubmit={handleAdd}
        className="bg-white rounded-[28px] border border-[#4C2371]/20 p-6 space-y-4 shadow-sm"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#4C2371] text-white flex items-center justify-center">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display font-bold text-lg text-[#080E12]">
              Invitar Miembro del Equipo
            </h2>
            <p className="text-xs text-[#4E4756]">
              Al agregarlo se envía automáticamente su <strong>correo real de invitación desde tu Gmail conectado</strong> con su enlace de acceso y permisos de rol.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            required
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre completo (ej. Ana Torres)"
            className="rounded-xl border border-[#4C2371]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#4C2371]"
          />
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ana@cranealo.com"
            className="rounded-xl border border-[#4C2371]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#4C2371]"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="rounded-xl border border-[#4C2371]/20 bg-[#F6F3FA] px-3.5 py-2.5 text-sm font-medium"
          >
            {roles.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={adding}
          className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-5 py-2.5 text-xs font-bold cursor-pointer"
        >
          <Mail className="w-4 h-4" />
          <span>{adding ? "Enviando invitación..." : "Agregar y Enviar Invitación por Correo"}</span>
        </button>
      </form>

      {/* Role Permissions Matrix */}
      <div className="bg-white rounded-[28px] border border-[#4C2371]/20 p-6 space-y-3 shadow-sm">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#4C2371]" />
          <h3 className="font-display font-bold text-base text-[#080E12]">
            Permisos activos por Rol en la App
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {(["ADMIN", "OPERATIVO", "FILMMAKER", "CLIENTE"] as AppRoleKey[]).map(
            (rKey) => {
              const perm = ROLE_PERMISSIONS[rKey];
              return (
                <div
                  key={rKey}
                  className="p-3 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 space-y-1"
                >
                  <div className="font-display font-bold text-xs text-[#4C2371]">
                    {perm.label}
                  </div>
                  <p className="text-[11px] text-[#4E4756] leading-snug">
                    {perm.description}
                  </p>
                </div>
              );
            }
          )}
        </div>
      </div>

      {/* Team Directory */}
      <div className="bg-white rounded-[28px] border border-[#4C2371]/20 p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#4C2371]" />
            <h3 className="font-display font-bold text-lg text-[#080E12]">
              Equipo Activo ({members.length})
            </h3>
          </div>
          <span className="font-tech text-[9px] text-[#4E4756]">
            ASIGNABLES EN CADA TARJETA · INVITACIÓN POR GMAIL
          </span>
        </div>

        <div className="space-y-2.5">
          {members.map((m) => (
            <div
              key={m.id}
              className="p-3.5 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-full text-white font-display font-bold text-sm flex items-center justify-center shrink-0 shadow-sm"
                  style={{ backgroundColor: m.avatarColor }}
                >
                  {m.initials}
                </div>
                <div>
                  <div className="font-display font-bold text-sm text-[#080E12]">
                    {m.name}
                  </div>
                  <div className="text-xs text-[#4E4756] font-mono">
                    {m.email} · {m._count.assignments} pieza(s) asignada(s)
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={m.role}
                  onChange={(e) => handleRoleChange(m.id, e.target.value)}
                  className="rounded-full border border-[#4C2371]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#4C2371]"
                >
                  {roles.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={sendingId === m.id}
                  onClick={() => handleResendInvite(m)}
                  title="Enviar / Reenviar invitación por correo"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-[#4C2371]/20 hover:border-[#4C2371] text-[11px] font-semibold text-[#4C2371] cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{sendingId === m.id ? "Enviando..." : "Invitar"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyInviteLink(m)}
                  title="Copiar enlace directo de acceso con este rol"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white border border-[#4C2371]/20 hover:border-[#4C2371] text-[11px] font-semibold text-[#080E12] cursor-pointer"
                >
                  {copiedId === m.id ? (
                    <Check className="w-3.5 h-3.5 text-[#00D294]" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleDelete(m.id, m.name)}
                  title="Quitar miembro"
                  className="p-2 rounded-full text-red-500 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
