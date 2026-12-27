"use client";

import React, { useEffect, useState } from "react";
import {
  FolderOpen,
  FileText,
  FileSpreadsheet,
  BarChart3,
  Download,
  ExternalLink,
  CheckCircle2,
} from "lucide-react";
import { StudioNavbar } from "@/components/StudioNavbar";

interface LibraryData {
  projects: Array<{
    id: string;
    name: string;
    clientName: string;
    driveFolderName: string;
    driveFolderUrl: string;
    brandGuidelines: string;
  }>;
  scripts: Array<{
    id: string;
    projectId: string;
    campaignName: string;
    monthLabel: string;
    videoCount: number;
    googleDocName: string;
    googleDocUrl: string;
    syncStatus: string;
    createdAt: string;
    project: { name: string; driveFolderName: string };
  }>;
  grids: Array<{
    id: string;
    projectId: string;
    title: string;
    monthLabel: string;
    horizonDays: number;
    googleSheetName: string;
    googleSheetUrl: string;
    syncStatus: string;
    rowsJson: string;
    createdAt: string;
    project: { name: string; driveFolderName: string };
  }>;
  reports: Array<{
    id: string;
    projectId: string;
    fileName: string;
    periodLabel: string;
    topInsights: string;
    createdAt: string;
    project: { name: string };
  }>;
}

export default function ClientDriveLibraryPage() {
  const [data, setData] = useState<LibraryData | null>(null);
  const [selectedClient, setSelectedClient] = useState<string>("ALL");

  useEffect(() => {
    fetch("/api/library")
      .then((r) => r.json())
      .then(setData);
  }, []);

  if (!data) {
    return (
      <div className="min-h-screen flex flex-col">
        <StudioNavbar />
        <div className="flex-1 flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-[#4C2371] border-t-transparent animate-spin" />
        </div>
      </div>
    );
  }

  const filterByClient = <T extends { projectId: string }>(arr: T[]) =>
    selectedClient === "ALL"
      ? arr
      : arr.filter((item) => item.projectId === selectedClient);

  const scripts = filterByClient(data.scripts);
  const grids = filterByClient(data.grids);
  const reports = filterByClient(data.reports);

  return (
    <div className="min-h-screen flex flex-col">
      <StudioNavbar />

      <section className="paper-grain border-b border-[#4C2371]/15">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-4">
          <div>
            <span className="font-tech text-[10px] text-[#4C2371] block mb-1">
              • REPOSITORIO POR CLIENTE · GOOGLE DOCS, GOOGLE SHEETS &amp; METRICOOL
            </span>
            <h1 className="font-display font-extrabold text-3xl text-[#080E12]">
              Drive de{" "}
              <span className="font-editorial text-[#7E4CA5]">Clientes.</span>
            </h1>
            <p className="text-sm text-[#4E4756] mt-1 max-w-2xl">
              Todos los guiones de video (Google Docs), parrillas estratégicas
              mensuales (Google Sheets) e informes de Metricool organizados en
              la carpeta de cada cliente.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setSelectedClient("ALL")}
              className={`px-4 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
                selectedClient === "ALL"
                  ? "bg-[#080E12] text-white border-[#080E12]"
                  : "bg-white text-[#4E4756] border-[#4C2371]/15"
              }`}
            >
              Todos los Clientes
            </button>
            {data.projects.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelectedClient(p.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
                  selectedClient === p.id
                    ? "bg-[#4C2371] text-white border-[#4C2371]"
                    : "bg-white text-[#080E12] border-[#4C2371]/15"
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                {p.name}
              </button>
            ))}
          </div>
        </div>
      </section>

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Parrillas Google Sheets */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[#046C4E]" />
            <h2 className="font-display font-bold text-xl text-[#080E12]">
              Parrillas Gráficas (Google Sheets · Formato 11 Columnas)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {grids.map((g) => {
              let rowCount = 0;
              try {
                rowCount = JSON.parse(g.rowsJson).length;
              } catch {
                rowCount = 0;
              }
              return (
                <div
                  key={g.id}
                  className="bg-white rounded-[24px] p-5 border border-[#4C2371]/15 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-tech text-[9px] text-[#046C4E]">
                        {g.project.driveFolderName || g.project.name}
                      </span>
                      <h3 className="font-display font-bold text-base text-[#080E12] mt-0.5">
                        {g.title}
                      </h3>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2.5 py-1 rounded-full bg-[#00D294]/15 text-[#046C4E] shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      {rowCount} ideas
                    </span>
                  </div>

                  <div className="text-xs text-[#4E4756] font-mono">
                    {g.googleSheetName} · {g.monthLabel} ({g.horizonDays} días)
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {g.googleSheetUrl.startsWith("/exports/") ? (
                      <a
                        href={g.googleSheetUrl}
                        download
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#080E12] hover:bg-[#4C2371] text-white px-4 py-1.5 text-xs font-semibold transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Descargar CSV / Abrir en Google Sheets</span>
                      </a>
                    ) : (
                      <a
                        href={g.googleSheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F3FA] text-[#4C2371] px-4 py-1.5 text-xs font-semibold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Ver en Google Drive</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Guiones Google Docs */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#4C2371]" />
            <h2 className="font-display font-bold text-xl text-[#080E12]">
              Guiones de Video (Google Docs · HOOK / CUERPO / CTA)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {scripts.map((s) => (
              <div
                key={s.id}
                className="bg-white rounded-[24px] p-5 border border-[#4C2371]/15 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-tech text-[9px] text-[#4C2371]">
                      {s.project.driveFolderName || s.project.name}
                    </span>
                    <h3 className="font-display font-bold text-base text-[#080E12] mt-0.5">
                      {s.campaignName}
                    </h3>
                  </div>
                  <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-[#F6F3FA] text-[#4C2371] font-bold">
                    {s.videoCount} video(s)
                  </span>
                </div>
                <div className="text-xs text-[#4E4756] font-mono">
                  {s.googleDocName} · {s.monthLabel}
                </div>
                <div>
                  <a
                    href={s.googleDocUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-4 py-1.5 text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir Guion (Google Doc)</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Reportes Metricool */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#7E4CA5]" />
            <h2 className="font-display font-bold text-xl text-[#080E12]">
              Informes de Metricool Analizados
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4">
            {reports.map((r) => (
              <div
                key={r.id}
                className="bg-white rounded-[24px] p-5 border border-[#4C2371]/15 shadow-sm space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-display font-bold text-base text-[#080E12]">
                    {r.fileName} —{" "}
                    <span className="text-[#4C2371]">{r.project.name}</span>
                  </div>
                  <span className="font-mono text-xs text-[#4E4756]">
                    {r.periodLabel}
                  </span>
                </div>
                <p className="text-xs text-[#4E4756] whitespace-pre-line bg-[#F6F3FA] p-3.5 rounded-2xl border border-[#4C2371]/10 leading-relaxed">
                  {r.topInsights}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
