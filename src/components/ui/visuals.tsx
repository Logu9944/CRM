"use client";

import React from "react";

export function SemiGauge({
  value,
  label,
  sublabel,
  color = "#2563eb",
  trackColor = "#e8eef7",
}: {
  value: number; // 0 to 100
  label: string;
  sublabel?: string;
  color?: string;
  trackColor?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const radius = 78;
  const circumference = Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative w-[200px] h-[112px]">
        <svg viewBox="0 0 200 112" className="w-full h-full overflow-visible">
          <path
            d="M 22 100 A 78 78 0 0 1 178 100"
            fill="none"
            stroke={trackColor}
            strokeWidth="16"
            strokeLinecap="round"
          />
          <path
            d="M 22 100 A 78 78 0 0 1 178 100"
            fill="none"
            stroke={color}
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: "stroke-dashoffset 0.6s ease" }}
          />
          <circle cx="100" cy="100" r="5" fill={color} />
        </svg>
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
          <span className="text-3xl font-bold tracking-tight text-slate-900">
            {clamped}%
          </span>
        </div>
      </div>
      <div className="mt-2 text-xs font-semibold text-slate-800">{label}</div>
      {sublabel && <div className="mt-0.5 text-[11px] text-slate-500">{sublabel}</div>}
    </div>
  );
}

const AVATAR_TONES = [
  "bg-blue-100 text-blue-700",
  "bg-indigo-100 text-indigo-700",
  "bg-emerald-100 text-emerald-700",
  "bg-amber-100 text-amber-700",
  "bg-violet-100 text-violet-700",
  "bg-cyan-100 text-cyan-700",
  "bg-rose-100 text-rose-700",
];

export function InitialAvatar({
  name,
  size = "md",
}: {
  name: string;
  size?: "sm" | "md" | "lg";
}) {
  const clean = (name || "?").trim();
  const parts = clean.split(/\s+/);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : clean.slice(0, 2).toUpperCase();
  let hash = 0;
  for (let i = 0; i < clean.length; i++) hash = clean.charCodeAt(i) + ((hash << 5) - hash);
  const tone = AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
  const sizeClass =
    size === "sm"
      ? "h-7 w-7 text-[10px]"
      : size === "lg"
      ? "h-12 w-12 text-sm"
      : "h-9 w-9 text-xs";

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${tone} ${sizeClass}`}
    >
      {initials}
    </div>
  );
}
