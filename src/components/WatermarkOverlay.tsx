"use client";

import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";

interface WatermarkOverlayProps {
  userName: string;
  role: string;
  deviceLabel?: string | null;
  studentCode?: string;
}

export function WatermarkOverlay({
  userName,
  role,
  deviceLabel,
  studentCode,
}: WatermarkOverlayProps) {
  const [timestamp, setTimestamp] = useState<string>("");
  const [alertText, setAlertText] = useState<string | null>(null);

  useEffect(() => {
    const updateTime = () => {
      const formatted = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      }).format(new Date());
      setTimestamp(formatted);
    };
    updateTime();
    const id = window.setInterval(updateTime, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const logDlp = (
      event:
        | "COPY_BLOCKED"
        | "CUT_BLOCKED"
        | "PRINT_BLOCKED"
        | "CONTEXT_MENU_BLOCKED"
        | "SCREENSHOT_SHORTCUT",
      msg: string
    ) => {
      setAlertText(msg);
      window.setTimeout(() => setAlertText(null), 3200);
      fetch("/api/security/dlp-event", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          event,
          path: window.location.pathname,
          studentCode,
        }),
      }).catch(() => {});
    };

    const onCopy = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      e.preventDefault();
      logDlp("COPY_BLOCKED", "Copying student records is disabled and logged to the audit chain.");
    };
    const onCut = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      e.preventDefault();
      logDlp("CUT_BLOCKED", "Cutting student data is disabled and logged.");
    };
    const onContext = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      e.preventDefault();
      logDlp("CONTEXT_MENU_BLOCKED", "Context menu is disabled on student screens (logged).");
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.key.toLowerCase() === "p" || e.key.toLowerCase() === "s")) {
        e.preventDefault();
        logDlp("PRINT_BLOCKED", "Printing and saving student pages are blocked and logged.");
      } else if (e.key === "PrintScreen") {
        logDlp("SCREENSHOT_SHORTCUT", "Screenshot shortcut detected and logged with your watermark.");
      }
    };

    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCut);
    document.addEventListener("contextmenu", onContext);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCut);
      document.removeEventListener("contextmenu", onContext);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [studentCode]);

  const watermarkText = `${userName} · ${role} · ${deviceLabel || "Office Device"} · ${timestamp || "LIVE IST"}`;
  const cells = Array.from({ length: 18 }, (_, i) => i);

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 overflow-hidden select-none"
      >
        <div className="grid grid-cols-3 gap-y-24 gap-x-10 -rotate-24 scale-125 opacity-[0.065] h-full w-full items-center justify-items-center pt-10">
          {cells.map((i) => (
            <div
              key={i}
              className="whitespace-nowrap text-[11px] font-bold tracking-wider uppercase text-slate-900"
            >
              {watermarkText}
            </div>
          ))}
        </div>
      </div>

      {/* Live watermark status footer strip */}
      <div className="pointer-events-none fixed bottom-2 right-3 z-40 hidden sm:flex items-center gap-2 rounded-full border border-slate-300/70 bg-white/85 px-3 py-1 text-[10px] font-medium text-slate-600 backdrop-blur shadow-sm">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
        <span>Watermarked:</span>
        <span className="font-semibold text-slate-800">{userName}</span>
        <span>·</span>
        <span>{timestamp || "IST"}</span>
      </div>

      {alertText && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 shadow-lg max-w-md">
          <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
          <span>{alertText}</span>
        </div>
      )}
    </>
  );
}
