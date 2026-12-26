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
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
        <div className="flex flex-1 flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, city, ID, or exact phone/email (blind index)…"
              className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900"
            />
          </div>
          <select
            value={stage}
            onChange={(e) => {
              setStage(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All pipeline stages</option>
            {PIPELINE_STAGES.map((st) => (
              <option key={st.key} value={st.key}>{st.label}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            title="Zero-Egress Policy: EduCRM intentionally has no CSV/Excel export endpoint anywhere."
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
          >
            <ShieldBan className="h-3.5 w-3.5" />
            Export Disabled
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3.5 py-2 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Walk-in Lead
          </button>
        </div>
      </div>

      {/* Security / Rate Telemetry Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-1">
        <div className="flex items-center gap-2">
          <Lock className="h-3.5 w-3.5 text-emerald-600" />
          <span>
            Showing max <strong>25 rows/page</strong> · Phone & email encrypted with AES-256-GCM and
            returned strictly masked
          </span>
        </div>
        {rateInfo && (
          <span className="font-mono text-slate-600">
            Velocity: {rateInfo.minuteCount}/{rateInfo.limit} list queries/min
          </span>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Data Table */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Masked Contact</th>
                <th className="py-3 px-4">Program & Source</th>
                <th className="py-3 px-4">Stage</th>
                <th className="py-3 px-4">DPDP</th>
                <th className="py-3 px-4">Counsellor</th>
                <th className="py-3 px-4 text-right">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 text-sm">
                    Loading encrypted student records…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500 text-sm">
                    No matching students found.
                  </td>
                </tr>
              ) : (
                items.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <Link href={`/students/${s.id}`} className="group block">
                        <div className="font-semibold text-slate-900 group-hover:text-indigo-700">
                          {s.fullName}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono text-[10px] text-slate-400">{s.studentCode}</span>
                          <span className="text-[11px] text-slate-500">· {s.city}</span>
                        </div>
                      </Link>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs text-slate-700 flex items-center gap-1">
                        <Lock className="h-3 w-3 text-emerald-600 shrink-0" />
                        <span>{s.phoneMasked}</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-400 mt-0.5 truncate max-w-[190px]">
                        {s.emailMasked}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-medium text-slate-800 max-w-[190px] truncate">
                        {s.programInterest}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{s.leadSource}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-col items-start gap-1">
                        <StageBadge stage={s.stage} />
                        <PriorityBadge priority={s.priority} />
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <ConsentBadge status={s.consentStatus} />
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {s.assignedTo?.name ?? <span className="text-amber-600">Unassigned</span>}
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-slate-500 whitespace-nowrap">
                      {formatRelativeIST(s.updatedAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
          <span>
            Page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong> ·{" "}
            <strong>{pagination.total}</strong> total students (cap: {pagination.maxPageSize}/page)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              disabled={page >= pagination.totalPages}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium disabled:opacity-40 cursor-pointer"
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
      if (!res.ok) {
        setError(data.error || "Failed to add student.");
      } else {
        onCreated();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Add Walk-in / Direct Lead</h3>
            <p className="text-[11px] text-slate-500">
              Phone & email are immediately AES-256-GCM encrypted and blind-indexed.
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4 text-slate-500" />
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={submit} className="grid sm:grid-cols-2 gap-3 text-sm">
          <input
            required
            placeholder="Full Name"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2"
          />
          <input
            required
            placeholder="Phone (+91 ...)"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2"
          />
          <input
            required
            type="email"
            placeholder="Email Address"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2"
          />
          <input
            required
            placeholder="City"
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2"
          />
          <input
            required
            placeholder="State"
            value={form.state}
            onChange={(e) => setForm({ ...form, state: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2"
          />
          <input
            required
            placeholder="Program Interest"
            value={form.programInterest}
            onChange={(e) => setForm({ ...form, programInterest: e.target.value })}
            className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2"
          />
          <textarea
            rows={2}
            placeholder="Initial notes (phone numbers/emails auto-scrubbed)"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2"
          />
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? "Encrypting & Saving…" : "Create Student"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
