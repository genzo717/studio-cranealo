"use client";

import React from "react";

interface CranealoLogoProps {
  dark?: boolean;
  compact?: boolean;
  subtitle?: string;
}

export function CranealoLogo({
  dark = false,
  compact = false,
  subtitle,
}: CranealoLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      {/* Logo Oficial Cranealo */}
      <div
        className={`shrink-0 flex items-center justify-center rounded-xl ${
          dark ? "bg-white p-1" : ""
        }`}
      >
        <img
          src="/cranealo-logo.png"
          alt="Cranealo"
          width={compact ? 28 : 34}
          height={compact ? 28 : 34}
          className="object-contain"
        />
      </div>

      <div className="flex flex-col leading-none">
        <span
          className={`font-display font-extrabold tracking-[-0.04em] ${
            compact ? "text-lg" : "text-xl"
          } ${dark ? "text-white" : "text-[#080E12]"}`}
        >
          cranealo
        </span>
        {subtitle && (
          <span
            className={`font-tech text-[9px] mt-0.5 ${
              dark ? "text-[#C07EFF]" : "text-[#4C2371]"
            }`}
          >
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
