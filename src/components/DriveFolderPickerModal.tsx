"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Folder,
  FolderOpen,
  ChevronRight,
  Search,
  X,
  Check,
  RefreshCw,
  HardDrive,
  ExternalLink,
  ArrowLeft,
  Link2,
} from "lucide-react";

function extractDriveFolderId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch) return folderMatch[1];
  const idParam = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParam) return idParam[1];
  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) return trimmed;
  return null;
}

export interface SelectedDriveFolder {
  id: string;
  name: string;
  webViewLink: string;
}

interface DriveFolderPickerModalProps {
  clientName: string;
  initialSelectedId?: string;
  onSelect: (folder: SelectedDriveFolder) => void;
  onClose: () => void;
}

const DEFAULT_ROOT_ID = "14NCd5MkuRbloAZCnEZvumN1wJMcMPMfF";

export function DriveFolderPickerModal({
  clientName,
  initialSelectedId,
  onSelect,
  onClose,
}: DriveFolderPickerModalProps) {
  const [breadcrumbs, setBreadcrumbs] = useState<SelectedDriveFolder[]>([
    {
      id: DEFAULT_ROOT_ID,
      name: "Carpeta de Clientes",
      webViewLink: `https://drive.google.com/drive/folders/${DEFAULT_ROOT_ID}`,
    },
  ]);
  const [folders, setFolders] = useState<SelectedDriveFolder[]>([]);
  const [selected, setSelected] = useState<SelectedDriveFolder | null>(null);
  const [search, setSearch] = useState("");
  const [directUrl, setDirectUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"DEFAULT_ROOT" | "MY_DRIVE">("DEFAULT_ROOT");

  const currentCrumb = breadcrumbs[breadcrumbs.length - 1];

  const fetchLevel = useCallback(async (parentId: string, q = "") => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (q.trim()) {
        qs.set("q", q.trim());
      } else {
        qs.set("parentId", parentId);
      }
      const res = await fetch(
        `/api/integrations/google/folders?${qs.toString()}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!json.connected) {
        setError("Google Drive no está conectado.");
        setFolders([]);
        return;
      }
      setFolders(Array.isArray(json.folders) ? json.folders : []);

      // Update root breadcrumb with its real folder name from Drive
      if (!q.trim() && json.currentFolder?.name) {
        setBreadcrumbs((prev) =>
          prev.map((c) =>
            c.id === parentId
              ? {
                  ...c,
                  name: json.currentFolder.name,
                  webViewLink: json.currentFolder.webViewLink || c.webViewLink,
                }
              : c
          )
        );
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLevel(currentCrumb.id, "");
    setSelected(null);
  }, [currentCrumb.id, fetchLevel]);

  const handleOpenFolder = (folder: SelectedDriveFolder) => {
    setSearch("");
    setSelected(null);
    setBreadcrumbs((prev) => [...prev, folder]);
  };

  const handleBreadcrumbClick = (idx: number) => {
    setSearch("");
    setSelected(null);
    setBreadcrumbs((prev) => prev.slice(0, idx + 1));
  };

  const handleSwitchRoot = (nextMode: "DEFAULT_ROOT" | "MY_DRIVE") => {
    setMode(nextMode);
    setSearch("");
    setSelected(null);
    if (nextMode === "DEFAULT_ROOT") {
      setBreadcrumbs([
        {
          id: DEFAULT_ROOT_ID,
          name: "Carpeta de Clientes",
          webViewLink: `https://drive.google.com/drive/folders/${DEFAULT_ROOT_ID}`,
        },
      ]);
    } else {
      setBreadcrumbs([
        {
          id: "MY_DRIVE",
          name: "Mi Unidad",
          webViewLink: "https://drive.google.com/drive/my-drive",
        },
      ]);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLevel(currentCrumb.id, search);
  };

  const handleUseDirectUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractDriveFolderId(directUrl);
    if (!id) {
      setError("Pega una URL válida de carpeta de Google Drive (ej. https://drive.google.com/drive/folders/...).");
      return;
    }
    setError("");
    setSearch("");
    setSelected(null);
    setBreadcrumbs([
      {
        id,
        name: "Cargando carpeta...",
        webViewLink: `https://drive.google.com/drive/folders/${id}`,
      },
    ]);
    setDirectUrl("");
  };

  const targetToConfirm =
    selected ||
    (currentCrumb.id !== "MY_DRIVE" ? currentCrumb : null);

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-white rounded-[28px] border border-[#4C2371]/25 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header — Google Drive style */}
        <div className="px-6 py-4 bg-[#080E12] text-white flex items-center justify-between border-b-2 border-[#4C2371]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[#4C2371] flex items-center justify-center shrink-0">
              <FolderOpen className="w-5 h-5 text-[#FACC15]" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base truncate">
                Seleccionar carpeta en Google Drive
              </h3>
              <p className="text-[11px] text-white/70 truncate">
                Cliente: <strong className="text-[#FACC15]">{clientName}</strong> · Doble clic para abrir una carpeta
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Direct URL Paste Bar */}
        <form
          onSubmit={handleUseDirectUrl}
          className="px-5 py-2.5 bg-white border-b border-[#4C2371]/15 flex flex-wrap items-center gap-2"
        >
          <div className="relative flex-1 min-w-[220px]">
            <Link2 className="w-3.5 h-3.5 text-[#4C2371] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={directUrl}
              onChange={(e) => setDirectUrl(e.target.value)}
              placeholder="¿Tienes el link directo? Pega la URL de la carpeta de Drive aquí..."
              className="w-full rounded-full border border-[#4C2371]/25 bg-[#F6F3FA]/60 pl-8 pr-3 py-1.5 text-xs font-mono text-[#080E12] placeholder:text-[#4E4756]/60 focus:outline-none focus:border-[#4C2371]"
            />
          </div>
          <button
            type="submit"
            disabled={!directUrl.trim()}
            className="px-3.5 py-1.5 rounded-full bg-[#080E12] hover:bg-[#4C2371] disabled:opacity-40 text-white text-xs font-bold cursor-pointer shrink-0 transition-colors"
          >
            Ir a esta URL
          </button>
        </form>

        {/* Toolbar: Root Switch + Search */}
        <div className="px-5 py-3 bg-[#F6F3FA] border-b border-[#4C2371]/15 flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex rounded-full bg-white p-1 border border-[#4C2371]/15 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => handleSwitchRoot("DEFAULT_ROOT")}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full cursor-pointer transition-colors ${
                mode === "DEFAULT_ROOT"
                  ? "bg-[#4C2371] text-white"
                  : "text-[#4E4756] hover:text-[#080E12]"
              }`}
            >
              <Folder className="w-3.5 h-3.5" />
              <span>Carpeta Clientes (Default)</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchRoot("MY_DRIVE")}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full cursor-pointer transition-colors ${
                mode === "MY_DRIVE"
                  ? "bg-[#4C2371] text-white"
                  : "text-[#4E4756] hover:text-[#080E12]"
              }`}
            >
              <HardDrive className="w-3.5 h-3.5" />
              <span>Mi Unidad</span>
            </button>
          </div>

          <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#4E4756] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar carpeta en Drive..."
              className="w-full rounded-full border border-[#4C2371]/20 bg-white pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-[#4C2371]"
            />
          </form>
        </div>

        {/* Breadcrumb Path Bar */}
        <div className="px-5 py-2.5 bg-white border-b border-[#4C2371]/10 flex items-center gap-1.5 overflow-x-auto text-xs">
          {breadcrumbs.length > 1 && (
            <button
              type="button"
              onClick={() => handleBreadcrumbClick(breadcrumbs.length - 2)}
              className="p-1 rounded-full hover:bg-[#F6F3FA] text-[#4C2371] cursor-pointer mr-1"
              title="Subir un nivel"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          )}
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={`${crumb.id}-${idx}`}>
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-[#4E4756]/50 shrink-0" />}
                <button
                  type="button"
                  onClick={() => handleBreadcrumbClick(idx)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    isLast
                      ? "font-bold text-[#4C2371] bg-[#F6F3FA]"
                      : "text-[#4E4756] hover:bg-[#F6F3FA] hover:text-[#080E12]"
                  }`}
                >
                  <Folder className="w-3.5 h-3.5 shrink-0" />
                  <span>{crumb.name}</span>
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {/* Folder Grid */}
        <div className="p-5 overflow-y-auto flex-1 min-h-[280px] bg-[#FBF9F4]/60">
          {error && (
            <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs mb-3">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-[#4C2371]">
              <RefreshCw className="w-6 h-6 animate-spin" />
              <span className="text-xs font-mono">Cargando carpetas de Google Drive...</span>
            </div>
          ) : folders.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <FolderOpen className="w-10 h-10 text-[#4C2371]/30 mx-auto" />
              <p className="text-sm font-semibold text-[#080E12]">
                No hay subcarpetas aquí
              </p>
              <p className="text-xs text-[#4E4756]">
                Puedes seleccionar directamente la carpeta actual (“{currentCrumb.name}”) abajo.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {folders.map((folder) => {
                const isSelected =
                  selected?.id === folder.id ||
                  (!selected && initialSelectedId === folder.id);
                return (
                  <div
                    key={folder.id}
                    onClick={() => setSelected(folder)}
                    onDoubleClick={() => handleOpenFolder(folder)}
                    className={`group p-3 rounded-2xl border transition-all cursor-pointer select-none flex items-center justify-between gap-2 ${
                      isSelected
                        ? "bg-[#4C2371]/10 border-[#4C2371] ring-1 ring-[#4C2371]/30 shadow-xs"
                        : "bg-white border-[#4C2371]/15 hover:border-[#4C2371]/45 hover:shadow-xs"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isSelected
                            ? "bg-[#4C2371] text-[#FACC15]"
                            : "bg-[#F6F3FA] text-[#4C2371]"
                        }`}
                      >
                        <Folder className="w-4 h-4 fill-current" />
                      </div>
                      <span className="text-xs font-semibold text-[#080E12] truncate">
                        {folder.name}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenFolder(folder);
                      }}
                      title="Abrir subcarpetas"
                      className="px-2 py-1 rounded-full bg-[#F6F3FA] group-hover:bg-[#4C2371] text-[#4C2371] group-hover:text-white text-[10px] font-bold transition-colors shrink-0 cursor-pointer"
                    >
                      Abrir
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Confirm Bar */}
        <div className="px-5 py-3.5 bg-white border-t border-[#4C2371]/15 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#4E4756] min-w-0 flex items-center gap-2">
            {targetToConfirm ? (
              <>
                <span className="w-2 h-2 rounded-full bg-[#00D294] shrink-0" />
                <span className="truncate">
                  Elegida:{" "}
                  <strong className="text-[#080E12]">{targetToConfirm.name}</strong>
                </span>
                <a
                  href={targetToConfirm.webViewLink}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#4C2371] hover:underline inline-flex items-center gap-0.5 shrink-0"
                >
                  <ExternalLink className="w-3 h-3" />
                </a>
              </>
            ) : (
              <span>Haz clic en una carpeta para seleccionarla</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-[#4C2371]/20 text-xs font-semibold text-[#4E4756] hover:bg-[#F6F3FA] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!targetToConfirm}
              onClick={() => {
                if (targetToConfirm) {
                  onSelect(targetToConfirm);
                }
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] disabled:opacity-40 text-white text-xs font-bold cursor-pointer shadow-sm"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Seleccionar esta carpeta</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
