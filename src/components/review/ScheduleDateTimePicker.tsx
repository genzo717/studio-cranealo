"use client";

import React, { useMemo, useState } from "react";
import { Calendar, Clock, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";

interface ScheduleDateTimePickerProps {
  /** Format: "YYYY-MM-DDTHH:mm" */
  value: string;
  onChange: (nextIsoMinute: string) => void;
}

const MONTHS_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const DAYS_SHORT = ["L", "M", "X", "J", "V", "S", "D"];

const PEAK_TIMES = [
  { label: "09:00 AM", h24: 9, m: 0 },
  { label: "12:00 PM", h24: 12, m: 0 },
  { label: "03:00 PM", h24: 15, m: 0 },
  { label: "06:00 PM", h24: 18, m: 0 },
  { label: "08:00 PM", h24: 20, m: 0 },
];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function parseIsoMinute(val: string): {
  year: number;
  month: number; // 0-indexed
  day: number;
  hour24: number;
  minute: number;
} {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(val || "");
  if (m) {
    return {
      year: Number(m[1]),
      month: Number(m[2]) - 1,
      day: Number(m[3]),
      hour24: Number(m[4]),
      minute: Number(m[5]),
    };
  }
  const d = new Date(Date.now() + 86400_000);
  return {
    year: d.getFullYear(),
    month: d.getMonth(),
    day: d.getDate(),
    hour24: 15,
    minute: 0,
  };
}

function formatIsoMinute(
  year: number,
  month: number,
  day: number,
  hour24: number,
  minute: number
): string {
  return `${year}-${pad(month + 1)}-${pad(day)}T${pad(hour24)}:${pad(minute)}`;
}

export function ScheduleDateTimePicker({
  value,
  onChange,
}: ScheduleDateTimePickerProps) {
  const parsed = useMemo(() => parseIsoMinute(value), [value]);
  const [viewYear, setViewYear] = useState(parsed.year);
  const [viewMonth, setViewMonth] = useState(parsed.month);

  const today = useMemo(() => {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
    };
  }, []);

  const period: "AM" | "PM" = parsed.hour24 >= 12 ? "PM" : "AM";
  const hour12 = parsed.hour24 % 12 === 0 ? 12 : parsed.hour24 % 12;

  const updateDate = (year: number, month: number, day: number) => {
    setViewYear(year);
    setViewMonth(month);
    onChange(formatIsoMinute(year, month, day, parsed.hour24, parsed.minute));
  };

  const updateTime = (nextHour24: number, nextMinute: number) => {
    onChange(
      formatIsoMinute(parsed.year, parsed.month, parsed.day, nextHour24, nextMinute)
    );
  };

  const handleHour12Change = (newH12: number) => {
    let h24 = newH12 % 12;
    if (period === "PM") h24 += 12;
    updateTime(h24, parsed.minute);
  };

  const handlePeriodToggle = (nextPeriod: "AM" | "PM") => {
    if (nextPeriod === period) return;
    const h24 =
      nextPeriod === "PM"
        ? (parsed.hour24 % 12) + 12
        : parsed.hour24 % 12;
    updateTime(h24, parsed.minute);
  };

  const applyQuickDay = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    updateDate(d.getFullYear(), d.getMonth(), d.getDate());
  };

  const applyNextMonday = () => {
    const d = new Date();
    const dayOfWeek = d.getDay(); // 0=Sun, 1=Mon...
    const daysUntilMon = dayOfWeek === 1 ? 7 : (8 - dayOfWeek) % 7 || 7;
    d.setDate(d.getDate() + daysUntilMon);
    updateDate(d.getFullYear(), d.getMonth(), d.getDate());
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Build calendar grid (Monday-first)
  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Convert JS Sunday=0..Saturday=6 to Monday=0..Sunday=6
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells: Array<{ day: number | null }> = [];
    for (let i = 0; i < startOffset; i++) cells.push({ day: null });
    for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d });
    return cells;
  }, [viewYear, viewMonth]);

  const humanSummary = `${parsed.day} ${MONTHS_ES[parsed.month].slice(0, 3)} ${parsed.year} · ${pad(hour12)}:${pad(parsed.minute)} ${period}`;

  return (
    <div className="rounded-2xl border border-[#4C2371]/15 bg-[#F6F3FA]/70 p-3.5 space-y-3">
      {/* Header summary */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-tech text-[9px] text-[#4C2371] inline-flex items-center gap-1.5">
          <Calendar className="w-3 h-3" />
          FECHA Y HORARIO DE PUBLICACIÓN
        </span>
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#4C2371] text-white text-[10px] font-mono font-bold">
          {humanSummary}
        </span>
      </div>

      {/* Quick day shortcuts */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { label: "Hoy", onClick: () => applyQuickDay(0) },
          { label: "Mañana", onClick: () => applyQuickDay(1) },
          { label: "+3 días", onClick: () => applyQuickDay(3) },
          { label: "Próx. Lunes", onClick: applyNextMonday },
        ].map((q) => (
          <button
            key={q.label}
            type="button"
            onClick={q.onClick}
            className="px-2.5 py-1 rounded-full bg-white hover:bg-[#4C2371]/10 border border-[#4C2371]/15 text-[10px] font-semibold text-[#4C2371] cursor-pointer transition-colors"
          >
            {q.label}
          </button>
        ))}
      </div>

      {/* Mini Calendar */}
      <div className="rounded-2xl bg-white border border-[#4C2371]/12 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={prevMonth}
            className="w-7 h-7 rounded-full hover:bg-[#F6F3FA] flex items-center justify-center text-[#4C2371] cursor-pointer"
            aria-label="Mes anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-display font-bold text-xs text-[#080E12]">
            {MONTHS_ES[viewMonth]} {viewYear}
          </span>
          <button
            type="button"
            onClick={nextMonth}
            className="w-7 h-7 rounded-full hover:bg-[#F6F3FA] flex items-center justify-center text-[#4C2371] cursor-pointer"
            aria-label="Mes siguiente"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {DAYS_SHORT.map((d) => (
            <span
              key={d}
              className="font-tech text-[9px] text-[#4E4756]/70 py-0.5"
            >
              {d}
            </span>
          ))}
          {calendarCells.map((cell, idx) => {
            if (cell.day === null) {
              return <div key={`empty-${idx}`} className="h-7" />;
            }
            const isSelected =
              cell.day === parsed.day &&
              viewMonth === parsed.month &&
              viewYear === parsed.year;
            const isToday =
              cell.day === today.day &&
              viewMonth === today.month &&
              viewYear === today.year;
            const cellDate = new Date(viewYear, viewMonth, cell.day);
            const todayDate = new Date(today.year, today.month, today.day);
            const isPast = cellDate < todayDate;

            return (
              <button
                key={`day-${cell.day}`}
                type="button"
                disabled={isPast}
                onClick={() => updateDate(viewYear, viewMonth, cell.day!)}
                className={`h-7 rounded-lg text-[11px] font-semibold transition-all relative flex items-center justify-center ${
                  isSelected
                    ? "bg-[#4C2371] text-white shadow-sm cursor-pointer"
                    : isPast
                    ? "text-[#4E4756]/30 cursor-not-allowed"
                    : isToday
                    ? "bg-[#F6F3FA] text-[#4C2371] border border-[#4C2371]/40 hover:bg-[#4C2371]/15 cursor-pointer"
                    : "text-[#080E12] hover:bg-[#F6F3FA] cursor-pointer"
                }`}
              >
                {cell.day}
                {isSelected && (
                  <span className="w-1 h-1 rounded-full bg-[#FACC15] absolute bottom-0.5" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Time Picker */}
      <div className="rounded-2xl bg-white border border-[#4C2371]/12 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-tech text-[9px] text-[#4E4756] inline-flex items-center gap-1">
            <Clock className="w-3 h-3 text-[#4C2371]" />
            HORARIO (PANAMÁ GMT-5)
          </span>
          <span className="font-tech text-[9px] text-[#7E4CA5] inline-flex items-center gap-1">
            <Sparkles className="w-2.5 h-2.5" />
            HORAS PICO
          </span>
        </div>

        {/* Peak hour quick pills */}
        <div className="flex flex-wrap gap-1">
          {PEAK_TIMES.map((pt) => {
            const active = parsed.hour24 === pt.h24 && parsed.minute === pt.m;
            return (
              <button
                key={pt.label}
                type="button"
                onClick={() => updateTime(pt.h24, pt.m)}
                className={`px-2 py-1 rounded-lg text-[10px] font-mono font-semibold cursor-pointer border transition-all ${
                  active
                    ? "bg-[#080E12] text-[#FACC15] border-[#080E12]"
                    : "bg-[#F6F3FA] text-[#4E4756] border-transparent hover:border-[#4C2371]/25"
                }`}
              >
                {pt.label}
              </button>
            );
          })}
        </div>

        {/* Custom Hour : Minute + AM/PM */}
        <div className="flex items-center gap-2 pt-0.5">
          <select
            aria-label="Hora"
            value={hour12}
            onChange={(e) => handleHour12Change(Number(e.target.value))}
            className="flex-1 rounded-xl border border-[#4C2371]/20 bg-[#F6F3FA]/60 px-2.5 py-1.5 text-xs font-mono font-bold text-[#080E12] focus:outline-none focus:border-[#4C2371]"
          >
            {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => (
              <option key={h} value={h}>
                {pad(h)} h
              </option>
            ))}
          </select>

          <span className="font-mono font-bold text-[#4C2371]">:</span>

          <select
            aria-label="Minutos"
            value={parsed.minute}
            onChange={(e) => updateTime(parsed.hour24, Number(e.target.value))}
            className="flex-1 rounded-xl border border-[#4C2371]/20 bg-[#F6F3FA]/60 px-2.5 py-1.5 text-xs font-mono font-bold text-[#080E12] focus:outline-none focus:border-[#4C2371]"
          >
            {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((min) => (
              <option key={min} value={min}>
                {pad(min)} min
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-[#4C2371]/20 overflow-hidden bg-[#F6F3FA]">
            {(["AM", "PM"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handlePeriodToggle(p)}
                className={`px-2.5 py-1.5 text-[11px] font-mono font-bold cursor-pointer transition-colors ${
                  period === p
                    ? "bg-[#4C2371] text-white"
                    : "text-[#4E4756] hover:text-[#080E12]"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
