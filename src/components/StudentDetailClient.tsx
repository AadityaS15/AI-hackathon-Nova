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
} from "lucide-react";
import { StageBadge, PriorityBadge, ConsentBadge } from "./Badge";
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

  const handleChannelChange = (ch: string) => {
    setChannel(ch);
    setBody(TEMPLATES[ch] ?? "");
  };

  const handleSendGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/gateway/send", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          studentId: student.id,
          channel,
          subject: subject || undefined,
          body,
          durationSeconds: channel === "CALL" || channel === "VIDEO" ? 240 : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gateway dispatch failed.");
      } else {
        flash(`Dispatched via ${data.provider} to ${data.maskedTarget} (raw PII never left server).`);
        setSubject("");
        await load();
      }
    } finally {
      setSending(false);
    }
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
        flash(`Simulated inbound ${channel.replace("_", " ")} event landed on unified timeline.`);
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
      flash("Follow-up task scheduled and audit logged.");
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
    return <div className="py-16 text-center text-sm text-slate-500">Opening watermarked record…</div>;
  }

  if (error && !student) {
    return (
      <div className="space-y-4">
        <Link href="/students" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Students
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 shrink-0" />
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

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/students"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Students
        </Link>
        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500">
          <Lock className="h-3.5 w-3.5 text-emerald-600" />
          <span>View logged to SHA-256 Audit Chain</span>
          {rateInfo && (
            <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-slate-700">
              {rateInfo.minuteCount}/{rateInfo.limit} views/min
            </span>
          )}
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Student Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">{student.fullName}</h1>
              <span className="font-mono text-xs bg-slate-100 border border-slate-200 rounded-md px-2 py-0.5 text-slate-600">
                {student.studentCode}
              </span>
              <StageBadge stage={student.stage} />
              <PriorityBadge priority={student.priority} />
              <ConsentBadge status={student.consentStatus} />
            </div>
            <p className="text-sm text-slate-600">
              <strong>{student.programInterest}</strong> · {student.campus} Campus · Intake{" "}
              {student.intakeYear} · {student.city}, {student.state} ({student.board}
              {student.percentage ? ` ${student.percentage}%` : ""})
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs">
                <Lock className="h-3.5 w-3.5 text-emerald-700" />
                <span className="font-mono font-semibold text-emerald-950">{student.phoneMasked}</span>
                <span className="text-[10px] text-emerald-700">AES-256-GCM</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs">
                <Lock className="h-3.5 w-3.5 text-emerald-700" />
                <span className="font-mono font-semibold text-emerald-950">{student.emailMasked}</span>
                <span className="text-[10px] text-emerald-700">Masked Only</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={student.stage}
              onChange={(e) =>
                updateField({ stage: e.target.value }, `Pipeline stage updated to ${e.target.value}.`)
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
            >
              {PIPELINE_STAGES.map((st) => (
                <option key={st.key} value={st.key}>Stage: {st.label}</option>
              ))}
            </select>

            {hasRoleLevel(userRole, "TEAM_LEAD") && (
              <select
                value={student.assignedToId ?? ""}
                onChange={(e) =>
                  updateField(
                    { assignedToId: e.target.value || null },
                    "Student reassigned and logged to audit chain."
                  )
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
              >
                <option value="">Unassigned</option>
                {staffList.map((st) => (
                  <option key={st.id} value={st.id}>{st.name}</option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>

      {/* Main 2-column Workspace */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left 2 cols: Omnichannel Gateway Composer + Unified Timeline */}
        <div className="lg:col-span-2 space-y-6">
          {/* Unified Gateway Composer */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <PhoneCall className="h-4 w-4 text-emerald-600" />
                  Unified Masked Omnichannel Gateway
                </h2>
                <p className="text-[11px] text-slate-500">
                  Server decrypts contact strictly in memory to dispatch — raw phone/email never hits your browser
                </p>
              </div>
              <button
                type="button"
                onClick={handleSimulateInbound}
                disabled={sending}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-semibold px-2.5 py-1.5 cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                Simulate Inbound
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 mb-3">
              {CHANNELS.map((ch) => (
                <button
                  key={ch.key}
                  type="button"
                  onClick={() => handleChannelChange(ch.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    channel === ch.key
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <ChannelIcon channel={ch.key} className="h-3.5 w-3.5" />
                  {ch.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSendGateway} className="space-y-3">
              {channel === "EMAIL" && (
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Email subject line…"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              )}
              <textarea
                rows={3}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={`Write ${channel.replace("_", " ")} message or call summary (any raw phone/email typed will be auto-scrubbed)…`}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-500 font-mono">
                  Target: {channel === "EMAIL" ? student.emailMasked : student.phoneMasked}
                </span>
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {sending ? "Dispatching…" : `Send via ${channel.replace("_", " ")}`}
                </button>
              </div>
            </form>
          </div>

          {/* Unified Timeline */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  One Timeline — All 7 Channels ({filteredInteractions.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Calls, WhatsApp, SMS, Email, Web Chat, Video & Walk-ins unified
                </p>
              </div>
              <select
                value={filterChannel}
                onChange={(e) => setFilterChannel(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
              >
                <option value="ALL">All channels</option>
                {CHANNELS.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </select>
            </div>
            <div className="divide-y divide-slate-100">
              {filteredInteractions.map((item) => (
                <div key={item.id} className="p-5 hover:bg-slate-50/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ChannelBadge channel={item.channel} />
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        {item.direction}
                      </span>
                      <span className="text-[10px] font-medium text-emerald-700">{item.status}</span>
                      {item.durationSeconds ? (
                        <span className="text-[10px] text-slate-500 font-mono">
                          {Math.round(item.durationSeconds / 60)}m {item.durationSeconds % 60}s
                        </span>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-slate-400">{formatIST(item.createdAt)}</span>
                  </div>
                  <div className="text-xs font-semibold text-slate-900 mt-2">
                    {item.subject || item.summary}
                  </div>
                  <p className="text-sm text-slate-700 mt-1 leading-relaxed">{item.body}</p>
                  <div className="flex flex-wrap items-center gap-3 mt-2 text-[10px] font-mono text-slate-400">
                    {item.maskedTarget && <span>target: {item.maskedTarget}</span>}
                    {item.providerRef && <span>ref: {item.providerRef}</span>}
                    {item.actor && <span>by: {item.actor.name}</span>}
                  </div>
                </div>
              ))}
              {filteredInteractions.length === 0 && (
                <div className="p-10 text-center text-xs text-slate-500">
                  No interactions on this channel yet. Use the gateway composer above!
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Sidebar: Notes, Follow-ups, DPDP Act Compliance */}
        <div className="space-y-6">
          {/* Counsellor Notes */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Counselling Notes</h3>
            <p className="text-[11px] text-slate-500">
              PII scrubber automatically redacts accidental phone numbers/emails.
            </p>
            <textarea
              rows={4}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              onClick={() => updateField({ notes: notesDraft }, "Notes saved (PII-scrubbed).")}
              className="w-full rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold py-2 cursor-pointer"
            >
              Save Notes
            </button>
          </div>

          {/* Follow-ups */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <CalendarPlus className="h-4 w-4 text-amber-600" />
              Follow-up Schedule
            </h3>
            <div className="space-y-2">
              {student.followUps.map((f) => (
                <label
                  key={f.id}
                  className="flex items-start gap-2 rounded-lg border border-slate-200 p-2.5 text-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={f.completed}
                    onChange={(e) => toggleFollowUp(f.id, e.target.checked)}
                    className="mt-0.5 accent-emerald-600"
                  />
                  <div className="min-w-0 flex-1">
                    <div className={f.completed ? "line-through text-slate-400" : "font-medium text-slate-800"}>
                      {f.title}
                    </div>
                    <div className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                      <Clock className="h-3 w-3" /> {formatRelativeIST(f.dueAt)} · {f.channel}
                    </div>
                  </div>
                </label>
              ))}
            </div>
            <form onSubmit={addFollowUp} className="space-y-2 pt-2 border-t border-slate-100">
              <input
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Next action title…"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <input
                required
                type="datetime-local"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold py-1.5 cursor-pointer"
              >
                + Schedule Follow-up
              </button>
            </form>
          </div>

          {/* DPDP Act 2027 Ledger */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 space-y-3">
            <h3 className="text-sm font-bold text-emerald-950 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              DPDP Act 2027 Compliance
            </h3>
            <div className="text-xs space-y-1.5 text-emerald-900">
              <div className="flex justify-between">
                <span className="text-emerald-700">Purpose</span>
                <span className="font-medium text-right max-w-[160px]">{student.consentPurpose}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-emerald-700">Consent Source</span>
                <span className="font-medium">{student.consentChannel ?? "Intake"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-emerald-700">Captured</span>
                <span>{formatIST(student.consentCapturedAt, false)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-emerald-700">Retention Until</span>
                <span>{formatIST(student.retentionExpiresAt, false)}</span>
              </div>
            </div>

            <div className="pt-2 border-t border-emerald-200/70 space-y-2">
              <button
                onClick={() =>
                  updateField({ consentStatus: "OPTED_OUT" }, "Marked Opted-Out. Outbound gateway blocked.")
                }
                className="w-full rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-semibold py-1.5 cursor-pointer"
              >
                Record Opt-Out (Stop Outbound)
              </button>
              <button
                onClick={() => requestErasure(false)}
                className="w-full rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-[11px] font-semibold py-1.5 cursor-pointer"
              >
                Flag Right-to-Erasure Request
              </button>
              {userRole === "ADMIN" && student.consentStatus !== "ERASED" && (
                <button
                  onClick={() => requestErasure(true)}
                  className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold py-1.5 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  Admin: Crypto-Shred PII Now
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
