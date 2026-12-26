"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  Lock,
  Plus,
  X,
  AlertTriangle,
  ShieldBan,
  Users,
} from "lucide-react";
import { StageBadge, PriorityBadge, ConsentBadge } from "./Badge";
import { PIPELINE_STAGES, formatRelativeIST } from "@/lib/utils";

interface StudentRow {
  id: string;
  studentCode: string;
  fullName: string;
  city: string;
  state: string;
  programInterest: string;
  leadSource: string;
  stage: string;
  priority: string;
  leadScore: number;
  phoneMasked: string;
  emailMasked: string;
  consentStatus: string;
  updatedAt: string;
  assignedTo: { id: string; name: string } | null;
}

interface Pagination {
  page: number;
  pageSize: number;
  maxPageSize: number;
  total: number;
  totalPages: number;
}

export function StudentsTableClient() {
  const [items, setItems] = useState<StudentRow[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    pageSize: 25,
    maxPageSize: 25,
    total: 0,
    totalPages: 1,
  });
  const [rateInfo, setRateInfo] = useState<{ minuteCount: number; limit: number } | null>(null);
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "25",
    });
    if (q.trim()) params.set("q", q.trim());
    if (stage) params.set("stage", stage);
    try {
      const res = await fetch(`/api/students?${params.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to load students.");
        setItems([]);
      } else {
        setItems(data.items);
        setPagination(data.pagination);
        setRateInfo(data.rateStatus ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, [page, q, stage]);

  useEffect(() => {
    const t = window.setTimeout(load, 180);
    return () => window.clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row gap-2.5 md:items-center md:justify-between">
        <div className="flex flex-1 flex-col sm:flex-row gap-2">
          <div className="relative flex-1 max-w-md">
            <Search className="h-3.5 w-3.5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, city, ID, or exact phone/email…"
              className="w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-3 py-1.5 text-[13px] focus-visible:outline-2 focus-visible:outline-[#0F766E]"
            />
          </div>
          <select
            value={stage}
            onChange={(e) => {
              setStage(e.target.value);
              setPage(1);
            }}
            className="rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[13px]"
          >
            <option value="">All stages</option>
            {PIPELINE_STAGES.map((st) => (
              <option key={st.key} value={st.key}>{st.label}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span
            title="Zero-Egress Policy: EduCRM has no CSV/Excel export endpoint anywhere."
            className="hidden sm:inline-flex items-center gap-1.5 rounded-[8px] border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[12px] font-medium text-rose-700 dark:text-rose-400"
          >
            <ShieldBan className="h-3.5 w-3.5" />
            Export Disabled
          </span>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#0F766E] hover:bg-[#0d5e58] text-white text-[13px] font-medium px-3 py-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Lead
          </button>
        </div>
      </div>

      {/* Rate & Masking Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--ink-muted)]">
        <span className="flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5 text-[#0F766E]" />
          Paginated at 25 max · AES-256-GCM at rest · Masked display only
        </span>
        {rateInfo && (
          <span className="font-mono">
            {rateInfo.minuteCount}/{rateInfo.limit} list queries/min
          </span>
        )}
      </div>

      {error && (
        <div className="rounded-[8px] border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={load} className="text-[12px] font-semibold underline cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Dense Table with Sticky Headers */}
      <div className="surface overflow-hidden">
        <div className="overflow-x-auto max-h-[68vh]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)]">
              <tr className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                <th className="py-2.5 px-4">Student</th>
                <th className="py-2.5 px-4">Masked Contact</th>
                <th className="py-2.5 px-4">Program &amp; Source</th>
                <th className="py-2.5 px-4">Stage</th>
                <th className="py-2.5 px-4">DPDP</th>
                <th className="py-2.5 px-4">Counsellor</th>
                <th className="py-2.5 px-4 text-right">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)] text-[13px]">
              {loading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="py-3 px-4">
                      <div className="h-5 w-full rounded-[6px] bg-[var(--bg-subtle)] animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 px-4 text-center">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-[8px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] mb-2">
                      <Users className="h-4 w-4 text-[var(--ink-muted)]" />
                    </div>
                    <div className="text-[14px] font-medium">No matching students</div>
                    <p className="text-[12px] text-[var(--ink-muted)] mt-1">
                      Adjust your search or stage filter, or add a walk-in lead.
                    </p>
                  </td>
                </tr>
              ) : (
                items.map((s) => (
                  <tr key={s.id} className="hover:bg-[var(--bg-subtle)] transition-colors duration-150">
                    <td className="py-2.5 px-4">
                      <Link href={`/students/${s.id}`} className="group block focus-visible:outline-2 focus-visible:outline-[#0F766E] rounded-[4px]">
                        <div className="font-semibold group-hover:text-[#0F766E]">{s.fullName}</div>
                        <div className="text-[11px] text-[var(--ink-muted)] font-mono">
                          {s.studentCode} · {s.city}
                        </div>
                      </Link>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[12px]">
                      <div className="flex items-center gap-1.5">
                        <Lock className="h-3 w-3 text-[#0F766E] shrink-0" />
                        <span>{s.phoneMasked}</span>
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)] truncate max-w-[180px]">
                        {s.emailMasked}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="text-[12px] font-medium max-w-[190px] truncate">{s.programInterest}</div>
                      <div className="text-[11px] text-[var(--ink-muted)]">{s.leadSource}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex flex-col items-start gap-1">
                        <StageBadge stage={s.stage} />
                        <PriorityBadge priority={s.priority} />
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <ConsentBadge status={s.consentStatus} />
                    </td>
                    <td className="py-2.5 px-4 text-[12px] text-[var(--ink-secondary)]">
                      {s.assignedTo?.name ?? <span className="text-amber-600">Unassigned</span>}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[12px] font-mono text-[var(--ink-muted)] whitespace-nowrap">
                      {formatRelativeIST(s.updatedAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] flex items-center justify-between text-[12px] text-[var(--ink-secondary)]">
          <span>
            Page <strong className="font-mono">{pagination.page}</strong> of{" "}
            <strong className="font-mono">{pagination.totalPages}</strong> ·{" "}
            <strong className="font-mono">{pagination.total}</strong> records
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              disabled={page >= pagination.totalPages}
              className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium disabled:opacity-40 cursor-pointer"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {showCreate && (
        <CreateStudentModal
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            load();
          }}
        />
      )}
    </div>
  );
}

function CreateStudentModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    city: "Bengaluru",
    state: "Karnataka",
    programInterest: "B.Tech Computer Science & AI",
    leadSource: "Walk-in",
    priority: "HIGH",
    notes: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/students", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to add student.");
      else onCreated();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="surface w-full max-w-lg p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[16px] font-semibold">Add Walk-in Lead</h3>
            <p className="text-[12px] text-[var(--ink-muted)]">
              Phone &amp; email are AES-256-GCM encrypted and blind-indexed immediately.
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-[8px] hover:bg-[var(--bg-subtle)] cursor-pointer">
            <X className="h-4 w-4 text-[var(--ink-muted)]" />
          </button>
        </div>

        {error && (
          <div className="rounded-[8px] bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-[12px] text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={submit} className="grid sm:grid-cols-2 gap-2.5 text-[13px]">
          <input
            required
            placeholder="Full Name"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            className="sm:col-span-2 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2"
          />
          <input
            required
            placeholder="Phone (+91 ...)"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2"
          />
          <input
            required
            type="email"
            placeholder="Email Address"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2"
          />
          <input
            required
            placeholder="City"
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
            className="rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2"
          />
          <input
            required
            placeholder="State"
            value={form.state}
            onChange={(e) => setForm({ ...form, state: e.target.value })}
            className="rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2"
          />
          <input
            required
            placeholder="Program Interest"
            value={form.programInterest}
            onChange={(e) => setForm({ ...form, programInterest: e.target.value })}
            className="sm:col-span-2 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2"
          />
          <textarea
            rows={2}
            placeholder="Initial notes (phone numbers/emails auto-scrubbed)"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className="sm:col-span-2 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2"
          />
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[8px] border border-[var(--border-strong)] px-3.5 py-1.5 text-[12px] font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-[8px] bg-[#0F766E] hover:bg-[#0d5e58] text-white px-4 py-1.5 text-[12px] font-medium cursor-pointer disabled:opacity-60"
            >
              {saving ? "Saving…" : "Create Student"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
