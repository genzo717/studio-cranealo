"use client";

import { useEffect, useState } from "react";

export type AppRoleKey = "ADMIN" | "OPERATIVO" | "FILMMAKER" | "CLIENTE";

export interface RolePermissions {
  label: string;
  description: string;
  canAccessSettings: boolean;
  canAccessClients: boolean;
  canAccessInbox: boolean;
  canAccessLibrary: boolean;
  canCreateContent: boolean;
  canDelete: boolean;
  canPublish: boolean;
}

export const ROLE_PERMISSIONS: Record<AppRoleKey, RolePermissions> = {
  ADMIN: {
    label: "Admin",
    description: "Control total: integraciones, equipo, clientes, crear/borrar y publicar.",
    canAccessSettings: true,
    canAccessClients: true,
    canAccessInbox: true,
    canAccessLibrary: true,
    canCreateContent: true,
    canDelete: true,
    canPublish: true,
  },
  OPERATIVO: {
    label: "Operativo",
    description: "Gestiona tablero, clientes, parrillas, inbox, envío a clientes y publicación.",
    canAccessSettings: false,
    canAccessClients: true,
    canAccessInbox: true,
    canAccessLibrary: true,
    canCreateContent: true,
    canDelete: false,
    canPublish: true,
  },
  FILMMAKER: {
    label: "Filmmaker",
    description: "Enfocado en producción: tablero, guiones, storyboards PDF, subir videos y To-Dos.",
    canAccessSettings: false,
    canAccessClients: false,
    canAccessInbox: false,
    canAccessLibrary: true,
    canCreateContent: false,
    canDelete: false,
    canPublish: false,
  },
  CLIENTE: {
    label: "Cliente",
    description: "Solo revisión y aprobación visual (vista Zero-Login).",
    canAccessSettings: false,
    canAccessClients: false,
    canAccessInbox: false,
    canAccessLibrary: false,
    canCreateContent: false,
    canDelete: false,
    canPublish: false,
  },
};

export interface ActiveSessionState {
  role: AppRoleKey;
  memberName: string;
  email?: string;
  authenticated?: boolean;
}

const STORAGE_KEY = "cranealo_active_role_session";

function normalizeRole(r?: string | null): AppRoleKey {
  const up = (r || "").toUpperCase();
  if (up === "OPERATIVO" || up === "FILMMAKER" || up === "CLIENTE") return up;
  return "ADMIN";
}

export function useActiveRole() {
  const [session, setSession] = useState<ActiveSessionState>({
    role: "ADMIN",
    memberName: "Admin",
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    // 1. Check real Corporate Google Session cookie (/api/auth/me)
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (data?.authenticated && data.user) {
          setSession({
            role: normalizeRole(data.user.role),
            memberName: data.user.name || data.user.email,
            email: data.user.email,
            authenticated: true,
          });
          return;
        }
        // 2. Fallback to invite URL param or local role preview
        const params = new URLSearchParams(window.location.search);
        const urlRole = params.get("role");
        const urlName = params.get("name");
        if (urlRole) {
          const next: ActiveSessionState = {
            role: normalizeRole(urlRole),
            memberName: urlName || normalizeRole(urlRole),
          };
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          setSession(next);
          return;
        }
        try {
          const raw = window.localStorage.getItem(STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            setSession({
              role: normalizeRole(parsed.role),
              memberName: String(parsed.memberName || "Admin"),
            });
          }
        } catch {
          // default ADMIN
        }
      })
      .catch(() => {});
  }, []);

  const switchRole = (role: AppRoleKey, memberName?: string) => {
    const next: ActiveSessionState = {
      role,
      memberName: memberName || ROLE_PERMISSIONS[role].label,
    };
    setSession(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("cranealo-role-change"));
    }
  };

  useEffect(() => {
    const onSync = () => {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          setSession({
            role: normalizeRole(parsed.role),
            memberName: String(parsed.memberName || "Admin"),
          });
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener("cranealo-role-change", onSync);
    return () => window.removeEventListener("cranealo-role-change", onSync);
  }, []);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STORAGE_KEY);
      window.location.href = "/login";
    }
  };

  return {
    role: session.role,
    memberName: session.memberName,
    email: session.email,
    authenticated: Boolean(session.authenticated),
    permissions: ROLE_PERMISSIONS[session.role],
    switchRole,
    logout,
  };
}
