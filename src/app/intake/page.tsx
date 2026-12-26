"use client";

import { useState } from "react";
import { ShieldCheck, CheckCircle2, Lock, Send } from "lucide-react";

const PROGRAMS = [
  "B.Tech Computer Science & AI",
  "B.Tech Data Science",
  "MBA (General Management)",
  "BBA Honours",
  "B.Des Interaction Design",
  "BA LL.B (Integrated Law)",
  "M.Sc Applied Economics",
];

export default function PublicIntakePage() {
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    city: "",
    state: "Karnataka",
    programInterest: PROGRAMS[0],
    campus: "Bengaluru",
    leadSource: "Website Form",
    message: "",
    consentGranted: true,
  });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ referenceCode: string; message: string; duplicate?: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/leads/intake", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit enquiry.");
      } else {
        setResult(data);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f7f9] py-10 px-4">
      <div className="max-w-xl mx-auto">
        <div className="flex items-center justify-center gap-2.5 mb-6">
          <div className="h-9 w-9 rounded-xl bg-slate-900 flex items-center justify-center">
            <Lock className="h-4 w-4 text-emerald-400" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900 leading-tight">University Admissions Enquiry</div>
            <div className="text-[11px] text-emerald-700 font-medium">
              Encrypted end-to-end with AES-256-GCM · DPDP Act 2027 Compliant
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8">
          {result ? (
            <div className="text-center py-6 space-y-4">
              <div className="h-12 w-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                {result.duplicate ? "Enquiry Linked to Your Profile" : "Application Enquiry Received"}
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">{result.message}</p>
              <div className="inline-block rounded-xl bg-slate-100 border border-slate-200 px-4 py-2 font-mono text-sm font-bold text-slate-900">
                Ref: {result.referenceCode}
              </div>
              <div>
                <button
                  onClick={() => setResult(null)}
                  className="text-xs font-semibold text-slate-700 underline underline-offset-2 cursor-pointer"
                >
                  Submit another enquiry
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <input
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="Aarav Sharma"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                  <input
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="aarav@example.com"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
                  <input
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="Bengaluru"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
                  <input
                    required
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Program Interest</label>
                  <select
                    value={form.programInterest}
                    onChange={(e) => setForm({ ...form, programInterest: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {PROGRAMS.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Source</label>
                  <select
                    value={form.leadSource}
                    onChange={(e) => setForm({ ...form, leadSource: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="Website Form">Website Form</option>
                    <option value="Education Fair">Education Fair</option>
                    <option value="Google Ads">Google Ads</option>
                    <option value="Instagram Reel">Instagram Reel</option>
                    <option value="Referral">Referral</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Questions for Counsellor (optional)</label>
                  <textarea
                    rows={3}
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    placeholder="Scholarship criteria, hostel availability, entrance dates…"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.consentGranted}
                  onChange={(e) => setForm({ ...form, consentGranted: e.target.checked })}
                  className="mt-0.5 accent-emerald-600"
                />
                <span>
                  <ShieldCheck className="inline h-3.5 w-3.5 mr-1 text-emerald-700" />
                  <strong>DPDP Act 2027 Notice:</strong> I consent to the university storing my contact
                  details encrypted at rest for admission counselling only. Counsellors will never view
                  my raw phone number or email. I may request erasure anytime.
                </span>
              </label>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold py-2.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {loading ? "Encrypting & allocating…" : "Submit Enquiry"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
