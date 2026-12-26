"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Lock,
  Send,
  ShieldCheck,
  Sparkles,
  CalendarPlus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  PhoneCall,
  Check,
  ChevronRight,
} from "lucide-react";
import { PriorityBadge, ConsentBadge } from "./Badge";
import { ChannelBadge, ChannelIcon } from "./ChannelIcon";
import { CHANNELS, PIPELINE_STAGES, formatIST, formatRelativeIST, hasRoleLevel } from "@/lib/utils";

interface StudentDetail {
  id: string;
  studentCode: string;
  fullName: string;
  city: string;
  state: string;
  board: string;
  percentage: number | null;
  programInterest: string;
  campus: string;
  intakeYear: number;
  leadSource: string;
  utmCampaign: string | null;
  stage: string;
  priority: string;
  leadScore: number;
  notes: string;
  phoneMasked: string;
  emailMasked: string;
  consentStatus: string;
  consentCapturedAt: string | null;
  consentChannel: string | null;
  consentPurpose: string;
  retentionExpiresAt: string | null;
  assignedToId: string | null;
  assignedTo: { id: string; name: string; email: string; role: string } | null;
  interactions: Array<{
    id: string;
    channel: string;
    direction: string;
    subject: string | null;
    summary: string;
    body: string;
    status: string;
    durationSeconds: number | null;
    providerRef: string | null;
    maskedTarget: string | null;
    createdAt: string;
    actor: { id: string; name: string; role: string } | null;
  }>;
  followUps: Array<{
    id: string;
    title: string;
    channel: string;
    dueAt: string;
    completed: boolean;
    assignedTo: { id: string; name: string };
  }>;
}

const TEMPLATES: Record<string, string> = {
  CALL: "Spoke regarding program structure, fee installments, and scholarship eligibility. Student requested brochure.",
  WHATSAPP: "Hi! Following up on your admission enquiry. Your counselling slot is confirmed — reply here with any questions.",
  SMS: "Reminder: Your university admission counselling session is scheduled. Check your registered portal for details.",
  EMAIL: "Thank you for exploring our upcoming intake. Please find program curriculum and scholarship deadlines attached.",
  WEB_CHAT: "Shared application link and campus virtual tour details via the admission chat widget.",
  VIDEO: "Scheduled a 20-minute masked video counselling session with the faculty mentor.",
  WALK_IN: "Visited campus admissions desk with parents. Completed campus tour and document checklist briefing.",
};

const QUICK_CALL_OUTCOMES = [
  { label: "Connected · Interested", subject: "Call outcome: Interested", body: "Connected via masked voice bridge. Student is interested and ready for counselling." },
  { label: "Callback Requested", subject: "Call outcome: Callback requested", body: "Student requested a callback later today with parents present." },
  { label: "No Answer / Voicemail", subject: "Call outcome: No answer", body: "Attempted masked call; no answer. Follow-up WhatsApp queued." },
  { label: "Fee & Scholarship Sent", subject: "Call outcome: Fee info shared", body: "Explained merit scholarship brackets and semester fee schedule on call." },
];

export function StudentDetailClient({
  studentId,
  userRole,
  staffList,
}: {
  studentId: string;
  userRole: string;
  staffList: Array<{ id: string; name: string; teamName: string }>;
}) {
  const [student, setStudent] = useState<StudentDetail | null>(null);
  const [rateInfo, setRateInfo] = useState<{ minuteCount: number; limit: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [contactMenu, setContactMenu] = useState<"phone" | "email" | null>(null);
  const [channel, setChannel] = useState<string>("WHATSAPP");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState(TEMPLATES.WHATSAPP);
  const [filterChannel, setFilterChannel] = useState<string>("ALL");
  const [sending, setSending] = useState(false);

  const [notesDraft, setNotesDraft] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState("");

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/students/${studentId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to load student.");
      } else {
        setStudent(data.student);
        setNotesDraft(data.student.notes ?? "");
        setRateInfo(data.rateStatus ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    load();
  }, [load]);

  const selectChannel = (ch: string) => {
    setChannel(ch);
    setBody(TEMPLATES[ch] ?? "");
    setContactMenu(null);
  };

  const dispatchMessage = async (payload: {
    channel: string;
    subject?: string;
    body: string;
    durationSeconds?: number;
  }) => {
    if (!student) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/gateway/send", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          studentId: student.id,
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gateway dispatch failed.");
      } else {
        flash(`Dispatched via ${data.provider} to ${data.maskedTarget} (in-memory decrypt only).`);
        setSubject("");
        await load();
      }
    } finally {
      setSending(false);
    }
  };

  const handleSendGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    await dispatchMessage({
      channel,
      subject: subject || undefined,
      body,
      durationSeconds: channel === "CALL" || channel === "VIDEO" ? 240 : undefined,
    });
  };

  const handleSimulateInbound = async () => {
    if (!student) return;
    setSending(true);
    try {
      const res = await fetch("/api/gateway/inbound", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          studentId: student.id,
          channel,
          body:
            channel === "CALL"
              ? "Missed callback attempt from student's registered number."
              : "Thanks! Can you also confirm hostel fees and merit scholarship cutoff?",
        }),
      });
      if (res.ok) {
        flash(`Inbound ${channel.replace("_", " ")} event recorded on unified timeline.`);
        await load();
      }
    } finally {
      setSending(false);
    }
  };

  const updateField = async (payload: Record<string, unknown>, successMsg: string) => {
    if (!student) return;
    const res = await fetch(`/api/students/${student.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      flash(successMsg);
      await load();
    } else {
      const data = await res.json();
      setError(data.error || "Update failed.");
    }
  };

  const addFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student || !taskTitle.trim() || !taskDue) return;
    const res = await fetch("/api/followups", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        studentId: student.id,
        title: taskTitle.trim(),
        channel,
        dueAt: new Date(taskDue).toISOString(),
      }),
    });
    if (res.ok) {
      setTaskTitle("");
      setTaskDue("");
      flash("Follow-up scheduled and audit logged.");
      await load();
    }
  };

  const toggleFollowUp = async (id: string, completed: boolean) => {
    const res = await fetch("/api/followups", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, completed }),
    });
    if (res.ok) await load();
  };

  const requestErasure = async (confirmShred: boolean) => {
    if (!student) return;
    const res = await fetch(`/api/students/${student.id}/erasure`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirmShred }),
    });
    const data = await res.json();
    if (res.ok) {
      flash(
        confirmShred
          ? "DPDP crypto-shredding complete. Contact PII permanently replaced."
          : "DPDP Right-to-Erasure request flagged for Admin review."
      );
      await load();
    } else {
      setError(data.error || "Erasure action failed.");
    }
  };

  if (loading && !student) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-6 w-36 rounded-[8px] bg-[var(--bg-muted)] animate-pulse" />
        <div className="surface p-6 space-y-4">
          <div className="h-7 w-64 rounded-[8px] bg-[var(--bg-muted)] animate-pulse" />
          <div className="h-4 w-96 rounded-[8px] bg-[var(--bg-subtle)] animate-pulse" />
          <div className="h-9 w-full rounded-[8px] bg-[var(--bg-subtle)] animate-pulse" />
        </div>
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 surface h-80 animate-pulse" />
          <div className="surface h-80 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error && !student) {
    return (
      <div className="space-y-4">
        <Link href="/students" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Students
        </Link>
        <div className="rounded-[8px] border border-rose-500/30 bg-rose-500/10 p-4 text-[13px] text-rose-700 dark:text-rose-300 flex items-center gap-3">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  if (!student) return null;

  const filteredInteractions =
    filterChannel === "ALL"
      ? student.interactions
      : student.interactions.filter((i) => i.channel === filterChannel);

  const currentStageIndex = PIPELINE_STAGES.findIndex((s) => s.key === student.stage);
  const nextStage =
    currentStageIndex >= 0 && currentStageIndex < PIPELINE_STAGES.length - 2
      ? PIPELINE_STAGES[currentStageIndex + 1]
      : null;

  return (
    <div className="space-y-4">
      {/* Top Breadcrumb & Audit Rate Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/students"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-[#0F766E] rounded-[8px]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Students
        </Link>
        <div className="flex items-center gap-2 text-[12px] font-mono text-[var(--ink-muted)]">
          <Lock className="h-3.5 w-3.5 text-[#0F766E]" />
          <span>{student.studentCode}</span>
          {rateInfo && (
            <span className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--ink-secondary)]">
              {rateInfo.minuteCount}/{rateInfo.limit} views/min
            </span>
          )}
        </div>
      </div>

      {toast && (
        <div className="rounded-[8px] border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-[13px] font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {error && (
        <div className="rounded-[8px] border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-[13px] font-medium text-rose-800 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Student Header: Name, Masked Contact Chips (action popover, never reveal), Stage Stepper */}
      <section className="surface p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[20px] font-semibold tracking-tight">{student.fullName}</h1>
              <PriorityBadge priority={student.priority} />
              <ConsentBadge status={student.consentStatus} />
            </div>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              <span className="font-medium text-[var(--ink-primary)]">{student.programInterest}</span> · {student.campus} · Intake {student.intakeYear} · {student.city}, {student.state} ({student.board}
              {student.percentage ? ` ${student.percentage}%` : ""})
            </p>

            {/* Masked Contact Chips — clicking opens Call / WhatsApp / SMS / Email actions, never reveals */}
            <div className="flex flex-wrap items-center gap-2 pt-1 relative">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setContactMenu((m) => (m === "phone" ? null : "phone"))}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:border-[#0F766E] px-2.5 py-1.5 text-[12px] font-mono text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-[#0F766E] cursor-pointer transition-colors"
                >
                  <Lock className="h-3 w-3 text-[#0F766E]" />
                  <span>{student.phoneMasked}</span>
                </button>
                {contactMenu === "phone" && (
                  <div className="absolute left-0 top-full mt-1.5 z-30 w-52 surface p-1.5 space-y-0.5">
                    <div className="px-2 py-1 text-[11px] font-medium text-[var(--ink-muted)] border-b border-[var(--border-hairline)]">
                      Masked Gateway Actions (No Reveal)
                    </div>
                    {(["CALL", "WHATSAPP", "SMS"] as const).map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => selectChannel(ch)}
                        className="w-full flex items-center gap-2 rounded-[6px] px-2 py-1.5 text-[12px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer text-left"
                      >
                        <ChannelIcon channel={ch} className="h-3.5 w-3.5 text-[#0F766E]" />
                        <span>Open {ch === "CALL" ? "Masked Call" : ch}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setContactMenu((m) => (m === "email" ? null : "email"))}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:border-[#0F766E] px-2.5 py-1.5 text-[12px] font-mono text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-[#0F766E] cursor-pointer transition-colors"
                >
                  <Lock className="h-3 w-3 text-[#0F766E]" />
                  <span>{student.emailMasked}</span>
                </button>
                {contactMenu === "email" && (
                  <div className="absolute left-0 top-full mt-1.5 z-30 w-52 surface p-1.5 space-y-0.5">
                    <div className="px-2 py-1 text-[11px] font-medium text-[var(--ink-muted)] border-b border-[var(--border-hairline)]">
                      Masked Gateway Actions (No Reveal)
                    </div>
                    <button
                      type="button"
                      onClick={() => selectChannel("EMAIL")}
                      className="w-full flex items-center gap-2 rounded-[6px] px-2 py-1.5 text-[12px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer text-left"
                    >
                      <ChannelIcon channel="EMAIL" className="h-3.5 w-3.5 text-[#0F766E]" />
                      <span>Compose Masked Email</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {hasRoleLevel(userRole, "TEAM_LEAD") && (
            <div className="shrink-0">
              <label className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1">
                Assigned Counsellor
              </label>
              <select
                value={student.assignedToId ?? ""}
                onChange={(e) =>
                  updateField(
                    { assignedToId: e.target.value || null },
                    "Student reassigned and logged to audit chain."
                  )
                }
                className="rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-[#0F766E]"
              >
                <option value="">Unassigned</option>
                {staffList.map((st) => (
                  <option key={st.id} value={st.id}>{st.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Stage Stepper */}
        <div className="pt-2 border-t border-[var(--border-hairline)]">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
            {PIPELINE_STAGES.map((st, idx) => {
              const isCurrent = st.key === student.stage;
              const isDone = idx < currentStageIndex && student.stage !== "LOST";
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => updateField({ stage: st.key }, `Stage moved to ${st.label}.`)}
                  className={`flex items-center justify-between gap-1.5 rounded-[8px] border px-2.5 py-1.5 text-[12px] font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0F766E] ${
                    isCurrent
                      ? "bg-[#0F766E] text-white border-[#0F766E]"
                      : isDone
                        ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]"
                        : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <span className="truncate">{st.label}</span>
                  {isDone && <Check className="h-3 w-3 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main 2-Column Workspace: Center Timeline + Right Rail */}
      <div className="grid lg:grid-cols-3 gap-4 items-start">
        {/* Center Column: 10s Call Outcome + Gateway Composer + Unified Timeline */}
        <div className="lg:col-span-2 space-y-4">
          {/* Sub-10-Second Call Outcome Bar */}
          <div className="surface p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold">
                <PhoneCall className="h-4 w-4 text-[#0F766E]" />
                <span>Quick Call Outcome (1-click masked log)</span>
              </div>
              <span className="text-[11px] font-mono text-[var(--ink-muted)]">{student.phoneMasked}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {QUICK_CALL_OUTCOMES.map((o) => (
                <button
                  key={o.label}
                  type="button"
                  disabled={sending}
                  onClick={() =>
                    dispatchMessage({
                      channel: "CALL",
                      subject: o.subject,
                      body: o.body,
                      durationSeconds: 180,
                    })
                  }
                  className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[#0F766E] hover:bg-[var(--accent-soft)] px-2.5 py-2 text-[12px] font-medium text-left transition-colors duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#0F766E]"
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          {/* Unified Gateway Composer */}
          <div className="surface p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-semibold">Masked Omnichannel Gateway</h2>
                <p className="text-[12px] text-[var(--ink-muted)]">
                  Decrypts strictly in server memory on send; raw contacts never reach the browser.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSimulateInbound}
                disabled={sending}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-muted)] text-[12px] font-medium px-2.5 py-1.5 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#0F766E]" />
                Simulate Inbound
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CHANNELS.map((ch) => (
                <button
                  key={ch.key}
                  type="button"
                  onClick={() => selectChannel(ch.key)}
                  className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1.5 text-[12px] font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0F766E] ${
                    channel === ch.key
                      ? "bg-[#0F766E] text-white border-[#0F766E]"
                      : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <ChannelIcon channel={ch.key} className="h-3.5 w-3.5" />
                  {ch.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSendGateway} className="space-y-2.5">
              {channel === "EMAIL" && (
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Email subject…"
                  className="w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] focus-visible:outline-2 focus-visible:outline-[#0F766E]"
                />
              )}
              <textarea
                rows={3}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={`Write ${channel.replace("_", " ")} message (raw phones/emails auto-scrubbed)…`}
                className="w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] focus-visible:outline-2 focus-visible:outline-[#0F766E]"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-mono text-[var(--ink-muted)]">
                  Target: {channel === "EMAIL" ? student.emailMasked : student.phoneMasked}
                </span>
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#0F766E] hover:bg-[#0d5e58] text-white text-[13px] font-medium px-3.5 py-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {sending ? "Dispatching…" : `Send ${channel.replace("_", " ")}`}
                </button>
              </div>
            </form>
          </div>

          {/* Unified 7-Channel Timeline */}
          <div className="surface overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
              <div className="text-[14px] font-semibold">
                Unified Timeline ({filteredInteractions.length})
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setFilterChannel("ALL")}
                  className={`rounded-[6px] px-2 py-1 text-[11px] font-medium cursor-pointer ${
                    filterChannel === "ALL"
                      ? "bg-[#0F766E] text-white"
                      : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
                  }`}
                >
                  All
                </button>
                {CHANNELS.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setFilterChannel(c.key)}
                    className={`rounded-[6px] px-2 py-1 text-[11px] font-medium cursor-pointer ${
                      filterChannel === c.key
                        ? "bg-[#0F766E] text-white"
                        : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[var(--border-hairline)]">
              {filteredInteractions.map((item) => (
                <div key={item.id} className="p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ChannelBadge channel={item.channel} />
                      <span className="text-[11px] font-mono uppercase text-[var(--ink-muted)]">
                        {item.direction} · {item.status}
                      </span>
                    </div>
                    <span className="text-[12px] font-mono text-[var(--ink-muted)]">
                      {formatIST(item.createdAt)}
                    </span>
                  </div>
                  <div className="text-[13px] font-semibold">{item.subject || item.summary}</div>
                  <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">{item.body}</p>
                  <div className="flex flex-wrap gap-3 text-[11px] font-mono text-[var(--ink-muted)]">
                    {item.maskedTarget && <span>target: {item.maskedTarget}</span>}
                    {item.providerRef && <span>ref: {item.providerRef}</span>}
                    {item.actor && <span>by: {item.actor.name}</span>}
                  </div>
                </div>
              ))}
              {filteredInteractions.length === 0 && (
                <div className="p-10 text-center text-[13px] text-[var(--ink-muted)]">
                  No timeline events for this channel yet. Send a message or log a quick call outcome above.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Rail: Next Action, Follow-ups, Quick Note, DPDP */}
        <div className="space-y-4">
          {/* Next Action */}
          <div className="surface p-4 space-y-2.5">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Next Action
            </div>
            {nextStage ? (
              <button
                type="button"
                onClick={() => updateField({ stage: nextStage.key }, `Advanced to ${nextStage.label}.`)}
                className="w-full flex items-center justify-between rounded-[8px] bg-[#0F766E] hover:bg-[#0d5e58] text-white px-3 py-2 text-[13px] font-medium cursor-pointer"
              >
                <span>Advance to {nextStage.label}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <div className="text-[12px] text-[var(--ink-secondary)]">
                Current stage: <strong>{student.stage}</strong>
              </div>
            )}
          </div>

          {/* Follow-ups */}
          <div className="surface p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold">
              <CalendarPlus className="h-4 w-4 text-[#0F766E]" />
              <span>Follow-ups ({student.followUps.filter((f) => !f.completed).length} open)</span>
            </div>
            <div className="space-y-2">
              {student.followUps.map((f) => (
                <label
                  key={f.id}
                  className="flex items-start gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2.5 text-[12px] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={f.completed}
                    onChange={(e) => toggleFollowUp(f.id, e.target.checked)}
                    className="mt-0.5 accent-[#0F766E]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className={f.completed ? "line-through text-[var(--ink-muted)]" : "font-medium"}>
                      {f.title}
                    </div>
                    <div className="text-[11px] font-mono text-[var(--ink-muted)] flex items-center gap-1 mt-0.5">
                      <Clock className="h-3 w-3" /> {formatRelativeIST(f.dueAt)} · {f.channel}
                    </div>
                  </div>
                </label>
              ))}
              {student.followUps.length === 0 && (
                <div className="text-[12px] text-[var(--ink-muted)]">No follow-ups scheduled.</div>
              )}
            </div>
            <form onSubmit={addFollowUp} className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
              <input
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Follow-up title…"
                className="w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12px]"
              />
              <input
                required
                type="datetime-local"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className="w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12px]"
              />
              <button
                type="submit"
                className="w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-muted)] text-[12px] font-medium py-1.5 cursor-pointer"
              >
                Schedule Follow-up
              </button>
            </form>
          </div>

          {/* Quick Note */}
          <div className="surface p-4 space-y-2.5">
            <div className="text-[13px] font-semibold">Quick Note</div>
            <p className="text-[11px] text-[var(--ink-muted)]">
              PII scrubber redacts raw numbers or emails automatically.
            </p>
            <textarea
              rows={3}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              className="w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-2 text-[12px]"
            />
            <button
              type="button"
              onClick={() => updateField({ notes: notesDraft }, "Notes saved (PII-scrubbed).")}
              className="w-full rounded-[8px] bg-[#0F766E] hover:bg-[#0d5e58] text-white text-[12px] font-medium py-1.5 cursor-pointer"
            >
              Save Note
            </button>
          </div>

          {/* DPDP Act 2027 */}
          <div className="surface p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold">
              <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
              <span>DPDP Act 2027</span>
            </div>
            <div className="text-[12px] space-y-1 text-[var(--ink-secondary)]">
              <div className="flex justify-between gap-2">
                <span className="text-[var(--ink-muted)]">Channel</span>
                <span>{student.consentChannel ?? "Intake"}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--ink-muted)]">Captured</span>
                <span className="font-mono">{formatIST(student.consentCapturedAt, false)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--ink-muted)]">Retention</span>
                <span className="font-mono">{formatIST(student.retentionExpiresAt, false)}</span>
              </div>
            </div>
            <div className="pt-2 border-t border-[var(--border-hairline)] space-y-1.5">
              <button
                type="button"
                onClick={() => updateField({ consentStatus: "OPTED_OUT" }, "Opt-out recorded.")}
                className="w-full rounded-[8px] border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-[12px] font-medium py-1.5 cursor-pointer"
              >
                Record Opt-Out
              </button>
              <button
                type="button"
                onClick={() => requestErasure(false)}
                className="w-full rounded-[8px] border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[12px] font-medium py-1.5 cursor-pointer"
              >
                Flag Erasure Request
              </button>
              {userRole === "ADMIN" && student.consentStatus !== "ERASED" && (
                <button
                  type="button"
                  onClick={() => requestErasure(true)}
                  className="w-full inline-flex items-center justify-center gap-1 rounded-[8px] bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-medium py-1.5 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  Crypto-Shred PII
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
