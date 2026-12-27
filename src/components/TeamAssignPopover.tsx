"use client";

import React, { useState } from "react";
import { Plus, Check } from "lucide-react";

export interface TeamMemberBrief {
  id: string;
  name: string;
  roleLabel: string;
  avatarColor: string;
  initials: string;
}

export interface AssignmentBrief {
  id: string;
  memberId: string;
  roleInAsset: string;
  member: TeamMemberBrief;
}

interface TeamAssignPopoverProps {
  assetId: string;
  assignments: AssignmentBrief[];
  allMembers: TeamMemberBrief[];
  onChanged: () => void;
}

export function TeamAssignPopover({
  assetId,
  assignments,
  allMembers,
  onChanged,
}: TeamAssignPopoverProps) {
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const toggleMember = async (memberId: string) => {
    setBusyId(memberId);
    try {
      await fetch(`/api/assets/${assetId}/assignments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId }),
      });
      onChanged();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="relative flex items-center gap-1">
      <div className="flex -space-x-1.5">
        {assignments.map((a) => (
          <div
            key={a.id}
            title={`${a.member.name} · ${a.roleInAsset || a.member.roleLabel}`}
            className="w-6 h-6 rounded-full text-white text-[9px] font-bold flex items-center justify-center border-2 border-white shadow-xs"
            style={{ backgroundColor: a.member.avatarColor }}
          >
            {a.member.initials}
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        title="Asignar miembros del equipo por rol"
        className="w-6 h-6 rounded-full bg-[#F6F3FA] hover:bg-[#4C2371] text-[#4C2371] hover:text-white flex items-center justify-center border border-[#4C2371]/20 transition-colors cursor-pointer"
      >
        <Plus className="w-3 h-3" />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-0 bottom-8 z-40 w-56 rounded-2xl bg-white border border-[#4C2371]/20 shadow-xl p-2 space-y-1">
            <div className="font-tech text-[8px] text-[#4C2371] px-2 py-1">
              ASIGNAR EQUIPO POR ROL
            </div>
            {allMembers.map((m) => {
              const isAssigned = assignments.some((a) => a.memberId === m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={busyId === m.id}
                  onClick={() => toggleMember(m.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl text-left transition-colors cursor-pointer ${
                    isAssigned
                      ? "bg-[#4C2371]/10 text-[#080E12]"
                      : "hover:bg-[#F6F3FA] text-[#4E4756]"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-6 h-6 rounded-full text-white text-[9px] font-bold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: m.avatarColor }}
                    >
                      {m.initials}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">
                        {m.name}
                      </div>
                      <div className="text-[10px] text-[#4E4756] truncate">
                        {m.roleLabel}
                      </div>
                    </div>
                  </div>
                  {isAssigned && (
                    <Check className="w-3.5 h-3.5 text-[#4C2371] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
