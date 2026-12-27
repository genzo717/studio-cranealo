"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  Inbox,
  Plus,
  Sparkles,
  FolderOpen,
  Settings,
  Building2,
  Shield,
  LogOut,
} from "lucide-react";
import { CranealoLogo } from "./CranealoLogo";
import { AppRoleKey, useActiveRole } from "@/lib/role-session";

interface StudioNavbarProps {
  unprocessedCount?: number;
  onNewAsset?: () => void;
}

export function StudioNavbar({
  unprocessedCount = 0,
  onNewAsset,
}: StudioNavbarProps) {
  const pathname = usePathname();
  const { role, email, authenticated, permissions, switchRole, logout } = useActiveRole();

  const allNavItems = [
    {
      href: "/",
      label: "Tablero Estudio",
      icon: LayoutGrid,
      active: pathname === "/" || pathname.startsWith("/assets"),
      visible: true,
    },
    {
      href: "/clients",
      label: "Clientes",
      icon: Building2,
      active: pathname === "/clients",
      visible: permissions.canAccessClients,
    },
    {
      href: "/library",
      label: "Drive & Parrillas",
      icon: FolderOpen,
      active: pathname === "/library",
      visible: permissions.canAccessLibrary,
    },
    {
      href: "/inbox",
      label: "Inbox de Revisión",
      icon: Inbox,
      active: pathname === "/inbox",
      badge: unprocessedCount,
      visible: permissions.canAccessInbox,
    },
  ];

  const navItems = allNavItems.filter((item) => item.visible);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#4C2371]/15 shadow-[0_8px_24px_-18px_rgba(8,14,18,0.2)]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="hover:opacity-90 transition-opacity">
            <CranealoLogo subtitle="STUDIO · CONTENIDOS" />
          </Link>

          <nav className="hidden md:flex items-center gap-1 bg-[#F6F3FA] p-1 rounded-full border border-[#4C2371]/10">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                    item.active
                      ? "bg-[#4C2371] text-white shadow-sm"
                      : "text-[#080E12] hover:text-[#4C2371] hover:bg-white/70"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                        item.active
                          ? "bg-[#FACC15] text-[#080E12]"
                          : "bg-[#9810FA] text-white"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {/* Active Role Selector (lets team & admin verify/use each role live) */}
          <div
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#F6F3FA] border border-[#4C2371]/20 text-xs"
            title="Rol activo en Cranealo Studio"
          >
            <Shield className="w-3.5 h-3.5 text-[#4C2371]" />
            <select
              aria-label="Rol activo"
              value={role}
              onChange={(e) => switchRole(e.target.value as AppRoleKey)}
              className="bg-transparent text-xs font-bold text-[#4C2371] focus:outline-none cursor-pointer"
            >
              <option value="ADMIN">Rol: Admin</option>
              <option value="OPERATIVO">Rol: Operativo</option>
              <option value="FILMMAKER">Rol: Filmmaker</option>
              <option value="CLIENTE">Rol: Cliente</option>
            </select>
          </div>

          {permissions.canAccessSettings && (
            <Link
              href="/settings"
              title="Configurar Google Drive, IA Real, Canva, Meta, Equipo y Roles"
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs font-medium transition-all ${
                pathname === "/settings"
                  ? "bg-[#080E12] text-white border-[#080E12]"
                  : "bg-[#F6F3FA] text-[#4C2371] border-[#4C2371]/20 hover:bg-[#4C2371] hover:text-white"
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Integraciones</span>
            </Link>
          )}

          {permissions.canCreateContent &&
            (onNewAsset ? (
              <button
                onClick={onNewAsset}
                className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-4 py-2 text-sm font-medium transition-all cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Nueva Pieza</span>
              </button>
            ) : (
              <Link
                href="/?new=1"
                className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-4 py-2 text-sm font-medium transition-all shadow-sm"
              >
                <Sparkles className="w-4 h-4" />
                <span>Ir al Tablero</span>
              </Link>
            ))}
          {authenticated && (
            <button
              type="button"
              onClick={logout}
              title={`Cerrar sesión (${email})`}
              className="p-2 rounded-full bg-[#F6F3FA] hover:bg-red-50 text-[#4E4756] hover:text-red-600 border border-[#4C2371]/15 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Mobile Nav */}
      <div className="flex md:hidden items-center justify-around border-t border-[#4C2371]/10 bg-white px-2 py-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${
                item.active
                  ? "bg-[#4C2371] text-white"
                  : "text-[#4E4756]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label.split(" ")[0]}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="px-1.5 rounded-full text-[9px] bg-[#FACC15] text-[#080E12] font-bold">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </header>
  );
}
