"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MessageSquare, Send, Lock, CheckCircle2, ArrowLeft } from "lucide-react";

interface ChatMsg {
  id: string;
  direction: string;
  body: string;
  createdAt: string;
}

const PROGRAMS = [
  "B.Tech Computer Science & AI",
  "B.Tech Data Science",
  "MBA (General Management)",
  "BBA Honours",
  "B.Des Interaction Design",
  "BA LL.B (Integrated Law)",
];

export default function PublicWebChatPage() {
  const [identified, setIdentified] = useState(false);
  const [refCode, setRefCode] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [ack, setAck] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [programInterest, setProgramInterest] = useState(PROGRAMS[0]);
  const [city, setCity] = useState("Bengaluru");
  const [draft, setDraft] = useState("");

  const loadThread = async () => {
    try {
      const res = await fetch("/api/chat", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setIdentified(Boolean(d.identified));
        setRefCode(d.referenceCode ?? null);
        setMessages(d.messages ?? []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadThread();
    const id = window.setInterval(loadThread, 5000);
    return () => window.clearInterval(id);
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setSending(true);
    setError(null);
    setAck(null);
    try {
      const payload = identified
        ? { message: draft.trim() }
        : { message: draft.trim(), fullName, phone, email, programInterest, city };
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send message.");
      } else {
        setDraft("");
        setAck(data.ack || "Message delivered live to the CRM timeline.");
        setRefCode(data.referenceCode);
        setIdentified(true);
        await loadThread();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f7f9] py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-slate-900 flex items-center justify-center">
              <MessageSquare className="h-4 w-4 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Admissions Live Web Chat</h1>
              <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                <Lock className="h-3 w-3" />
                AES-256-GCM encrypted · Flows straight onto the unified CRM timeline
              </p>
            </div>
          </div>
          <Link href="/login" className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1">
            <ArrowLeft className="h-3.5 w-3.5" /> Staff Login
          </Link>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden flex flex-col min-h-[540px]">
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">
              {refCode ? `Connected · Ref ${refCode}` : "Start a conversation with Admissions"}
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Gateway
            </span>
          </div>

          <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[380px]">
            {loading ? (
              <div className="text-center text-xs text-slate-400 py-10">Loading conversation…</div>
            ) : messages.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 leading-relaxed">
                Ask about scholarships, placements, hostel life, or deadlines. Your mobile number and
                email are encrypted at rest and matched via blind index — counsellors never see your
                raw contact details.
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.direction === "INBOUND" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                      m.direction === "INBOUND"
                        ? "bg-slate-900 text-white rounded-br-sm"
                        : "bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-bl-sm"
                    }`}
                  >
                    <div>{m.body}</div>
                    <div
                      className={`text-[10px] mt-1 ${
                        m.direction === "INBOUND" ? "text-slate-400" : "text-emerald-700"
                      }`}
                    >
                      {m.direction === "INBOUND" ? "You" : "Counsellor (Masked Gateway)"}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {ack && (
            <div className="mx-5 mb-2 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{ack}</span>
            </div>
          )}
          {error && (
            <div className="mx-5 mb-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSend} className="p-4 border-t border-slate-100 bg-slate-50/70 space-y-3">
            {!identified && (
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your Full Name"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2"
                />
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Mobile (+91 ...)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2"
                />
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email Address"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2"
                />
                <select
                  value={programInterest}
                  onChange={(e) => setProgramInterest(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2"
                >
                  {PROGRAMS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2"
                />
              </div>
            )}

            <div className="flex gap-2">
              <input
                required
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Type your message…"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2.5 cursor-pointer disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? "Sending…" : "Send"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
