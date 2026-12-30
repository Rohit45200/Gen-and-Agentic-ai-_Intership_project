import { useState } from "react";
import { LogOut, Plus, QrCode, Search, UserPlus } from "lucide-react";
import type {
  HostEmployee,
  Visit,
  VisitPurpose,
  Visitor,
  Zone,
} from "../types";
import {
  formatShortDateTime,
  formatShortTime,
  LIFECYCLE_ORDER,
} from "../utils/biometrics";
import { Avatar } from "./Avatar";
import { QrCodeImg } from "./QrCodeImg";

/* ===================== VISITORS ===================== */
interface VisitorsViewProps {
  visitors: Visitor[];
  visits: Visit[];
  hosts: HostEmployee[];
  onSendToKiosk: (visitId?: string) => void;
}

export function VisitorsView({ visitors, visits, hosts, onSendToKiosk }: VisitorsViewProps) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("All");
  const [selectedId, setSelectedId] = useState<string>(visitors[0]?.id ?? "");

  const filtered = visitors.filter((v) => {
    const matchText =
      v.name.toLowerCase().includes(query.toLowerCase()) ||
      v.company.toLowerCase().includes(query.toLowerCase()) ||
      v.id.toLowerCase().includes(query.toLowerCase());
    const matchType = typeFilter === "All" || v.visitorType === typeFilter;
    return matchText && matchType;
  });

  const selected = visitors.find((v) => v.id === selectedId) ?? filtered[0] ?? null;
  const visitorVisits = selected ? visits.filter((vis) => vis.visitorId === selected.id) : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Visitor Directory</h2>
            <p className="text-xs text-slate-500">
              Showing {filtered.length} active profiles (campus archive scale: 5,000 visitors)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, company, ID…"
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="All">All Types</option>
              <option value="Returning">Returning</option>
              <option value="Guest">Guest</option>
              <option value="Contractor">Contractor</option>
              <option value="Candidate">Candidate</option>
              <option value="Courier">Courier</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-2 font-medium">Visitor</th>
                <th className="py-2 font-medium">Type & ID</th>
                <th className="py-2 font-medium text-right">Prior Visits</th>
                <th className="py-2 font-medium text-right">Violations</th>
                <th className="py-2 font-medium text-right">Consent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((v) => (
                <tr
                  key={v.id}
                  onClick={() => setSelectedId(v.id)}
                  className={`cursor-pointer transition-colors ${
                    selected?.id === v.id ? "bg-blue-50/70" : "hover:bg-slate-50"
                  }`}
                >
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={v.name} photoPath={v.photoPath} size="sm" />
                      <div>
                        <p className="text-xs font-medium text-slate-900">{v.name}</p>
                        <p className="text-[11px] text-slate-500">{v.company}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 text-xs text-slate-700">
                    {v.visitorType} · <span className="text-slate-500">{v.governmentIdType}</span>
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-xs text-slate-700">
                    {v.priorVisitsCount}
                  </td>
                  <td
                    className={`py-2.5 text-right font-mono tabular-nums text-xs font-medium ${
                      v.priorViolations > 0 ? "text-red-700" : "text-slate-400"
                    }`}
                  >
                    {v.priorViolations}
                  </td>
                  <td className="py-2.5 text-right text-xs">
                    <span className={v.consentCaptured ? "text-emerald-700" : "text-amber-700"}>
                      {v.consentCaptured ? "Verified" : "Pending"}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                    No matching visitor profiles. Try clearing filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Drill-down Panel */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
        {!selected ? (
          <p className="text-xs text-slate-500 py-8 text-center">Select a visitor to inspect details.</p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Avatar name={selected.name} photoPath={selected.photoPath} size="lg" />
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-slate-900 truncate">{selected.name}</h3>
                <p className="text-xs text-slate-600 truncate">{selected.company}</p>
                <p className="text-[11px] text-slate-400 font-mono mt-0.5">{selected.id}</p>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Email</span>
                <span className="text-slate-800 truncate max-w-[200px]">{selected.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Phone</span>
                <span className="font-mono text-slate-800">{selected.phone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Government ID</span>
                <span className="text-slate-800">{selected.governmentIdType}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Embedding Hash</span>
                <span className="font-mono text-[11px] text-slate-700 truncate max-w-[175px]">
                  {selected.embeddingHash}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">GDPR/DPDP Consent</span>
                <span className={selected.consentCaptured ? "text-emerald-700 font-medium" : "text-amber-700 font-medium"}>
                  {selected.consentCaptured ? "Captured" : "Required at Kiosk"}
                </span>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <p className="text-xs font-semibold text-slate-800 mb-2">
                Visit Lifecycle History ({visitorVisits.length})
              </p>
              <div className="space-y-2 max-h-[260px] overflow-y-auto">
                {visitorVisits.map((vis) => {
                  const host = hosts.find((h) => h.id === vis.hostId);
                  return (
                    <div key={vis.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-900">{vis.purpose}</span>
                        <span className="font-mono text-[11px] text-slate-600">{vis.status}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Host: {host?.name} · {formatShortDateTime(vis.expectedStart)}
                      </p>
                      <div className="mt-1 flex items-center justify-between text-[11px] font-mono text-slate-600">
                        <span>Cosine {vis.faceMatchScore.toFixed(2)}</span>
                        <span className={vis.riskScore >= 0.6 ? "text-red-700 font-medium" : "text-emerald-700"}>
                          Risk {vis.riskScore.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  );
                })}
                {visitorVisits.length === 0 && (
                  <p className="text-xs text-slate-400">No visits recorded for this visitor yet.</p>
                )}
              </div>
            </div>

            <button
              onClick={() => onSendToKiosk(visitorVisits.find((v) => v.status === "PRE_REGISTERED")?.id)}
              className="w-full py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
            >
              Open in Check-In Kiosk
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ===================== PRE-REGISTRATION ===================== */
interface PreRegistrationViewProps {
  visitors: Visitor[];
  hosts: HostEmployee[];
  zones: Zone[];
  visits: Visit[];
  onCreatePreReg: (payload: {
    name: string;
    company: string;
    email: string;
    hostId: string;
    purpose: VisitPurpose;
    zoneId: string;
    expectedStart: string;
    durationMinutes: number;
  }) => Visit;
  onSendToKiosk: (visitId: string) => void;
}

export function PreRegistrationView({
  visitors,
  hosts,
  zones,
  visits,
  onCreatePreReg,
  onSendToKiosk,
}: PreRegistrationViewProps) {
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [hostId, setHostId] = useState(hosts[0]?.id ?? "");
  const [purpose, setPurpose] = useState<VisitPurpose>("Meeting");
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? "");
  const [expectedTime, setExpectedTime] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [duration, setDuration] = useState(60);
  const [createdVisit, setCreatedVisit] = useState<Visit | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const upcoming = visits.filter(
    (v) => v.status === "PRE_REGISTERED" || v.status === "ARRIVED"
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !company.trim()) {
      setFormError("Visitor name and company are required.");
      return;
    }
    setFormError(null);
    const created = onCreatePreReg({
      name: name.trim(),
      company: company.trim(),
      email: email.trim() || `${name.trim().toLowerCase().replace(/\s+/g, ".")}@guest.com`,
      hostId,
      purpose,
      zoneId,
      expectedStart: new Date(expectedTime).toISOString(),
      durationMinutes: duration,
    });
    setCreatedVisit(created);
    setName("");
    setCompany("");
    setEmail("");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <UserPlus className="w-4 h-4 text-slate-700" />
          <h2 className="text-lg font-semibold text-slate-900">Create Pre-Registration</h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Visitor Full Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Jordan Patel"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Company</label>
              <input
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Organization"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="guest@company.com"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Host Employee</label>
              <select
                value={hostId}
                onChange={(e) => setHostId(e.target.value)}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
              >
                {hosts.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({h.dept})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Visit Purpose</label>
              <select
                value={purpose}
                onChange={(e) => setPurpose(e.target.value as VisitPurpose)}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="Meeting">Meeting</option>
                <option value="Interview">Interview</option>
                <option value="Contractor">Contractor</option>
                <option value="Delivery">Delivery</option>
                <option value="Event">Event</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Destination Zone</label>
            <select
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
            >
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name} · {z.securityLevel} ({z.building})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Expected Arrival</label>
              <input
                type="datetime-local"
                value={expectedTime}
                onChange={(e) => setExpectedTime(e.target.value)}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Duration (mins)</label>
              <input
                type="number"
                min={15}
                max={480}
                step={15}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white font-mono"
              />
            </div>
          </div>

          {formError && <p className="text-xs text-red-700">{formError}</p>}

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Register &amp; Generate QR Pass
          </button>
        </form>

        {createdVisit && (
          <div className="mt-5 pt-4 border-t border-slate-200 flex items-center gap-4">
            <QrCodeImg value={createdVisit.qrCodeToken} size={96} />
            <div className="text-xs space-y-1">
              <p className="font-semibold text-emerald-700">Pre-registration created</p>
              <p className="font-mono text-slate-800">{createdVisit.qrCodeToken}</p>
              <p className="text-slate-500">Expires 24h after expected start window.</p>
              <button
                onClick={() => onSendToKiosk(createdVisit.id)}
                className="text-blue-700 font-medium hover:underline cursor-pointer"
              >
                Send to Kiosk →
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Upcoming Pre-Registrations</h2>
            <p className="text-xs text-slate-500">
              {upcoming.length} scheduled visits awaiting kiosk check-in
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {upcoming.map((visit) => {
            const v = visitors.find((x) => x.id === visit.visitorId);
            const h = hosts.find((x) => x.id === visit.hostId);
            const z = zones.find((x) => x.id === visit.targetZoneId);
            return (
              <div key={visit.id} className="py-3.5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <QrCodeImg value={visit.qrCodeToken} size={52} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{v?.name}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {v?.company} · {visit.purpose} · Host: {h?.name}
                    </p>
                    <p className="text-[11px] text-slate-400 font-mono mt-0.5 tabular-nums">
                      {visit.qrCodeToken} · {z?.name} · {formatShortDateTime(visit.expectedStart)}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => onSendToKiosk(visit.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" /> Check In at Kiosk
                </button>
              </div>
            );
          })}
          {upcoming.length === 0 && (
            <p className="py-10 text-center text-xs text-slate-500">
              No pending pre-registrations. Create one using the form.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ===================== CHECK-OUT ===================== */
interface CheckOutViewProps {
  visitors: Visitor[];
  hosts: HostEmployee[];
  zones: Zone[];
  visits: Visit[];
  onCheckOut: (visitId: string) => void;
  onAutoCheckoutAll: () => void;
}

export function CheckOutView({
  visitors,
  hosts,
  zones,
  visits,
  onCheckOut,
  onAutoCheckoutAll,
}: CheckOutViewProps) {
  const active = visits.filter(
    (v) => v.status === "CHECKED_IN" || v.status === "IN_PREMISES"
  );
  const completed = visits
    .filter((v) => v.status === "CHECKED_OUT" || v.status === "ARCHIVED")
    .slice(0, 8);

  const calcElapsedMins = (iso: string | null) => {
    if (!iso) return 0;
    return Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  };

  return (
    <div className="space-y-5">
      {/* 7-State Machine Overview Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <p className="text-xs font-semibold text-slate-700 mb-2">
          7-State Visitor Lifecycle Enforcement
        </p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-slate-600">
          {LIFECYCLE_ORDER.map((state, idx) => (
            <span key={state} className="inline-flex items-center gap-2">
              <span className="text-slate-900 font-medium">{state}</span>
              {idx < LIFECYCLE_ORDER.length - 1 && <span className="text-slate-300">→</span>}
            </span>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Active Visitors on Premises ({active.length})
            </h2>
            <p className="text-xs text-slate-500">
              Check-out revokes proximity badge credentials and archives the visit record
            </p>
          </div>
          <button
            onClick={onAutoCheckoutAll}
            disabled={active.length === 0}
            className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Run End-of-Day Auto-Checkout
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-2 font-medium">Visitor</th>
                <th className="py-2 font-medium">Badge & State</th>
                <th className="py-2 font-medium">Host / Zone</th>
                <th className="py-2 font-medium text-right">Checked In</th>
                <th className="py-2 font-medium text-right">Elapsed</th>
                <th className="py-2 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {active.map((visit) => {
                const v = visitors.find((x) => x.id === visit.visitorId);
                const h = hosts.find((x) => x.id === visit.hostId);
                const z = zones.find((x) => x.id === visit.targetZoneId);
                const elapsed = calcElapsedMins(visit.actualCheckin);
                const overstay = elapsed > 240;
                return (
                  <tr key={visit.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={v?.name ?? "Visitor"} photoPath={v?.photoPath} size="sm" />
                        <div>
                          <p className="text-xs font-medium text-slate-900">{v?.name}</p>
                          <p className="text-[11px] text-slate-500">{v?.company}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-xs font-mono text-slate-700">
                      {visit.badgeId} · <span className="text-slate-500">{visit.status}</span>
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-700">
                      {h?.name} · <span className="text-slate-500">{z?.name}</span>
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-xs text-slate-600">
                      {formatShortTime(visit.actualCheckin)}
                    </td>
                    <td
                      className={`py-3 text-right font-mono tabular-nums text-xs font-medium ${
                        overstay ? "text-red-700" : "text-slate-700"
                      }`}
                    >
                      {elapsed} min{overstay ? " (Overstay)" : ""}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => onCheckOut(visit.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" /> Check Out
                      </button>
                    </td>
                  </tr>
                );
              })}
              {active.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                    All visitors have been checked out.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-900 mb-3">
          Recently Checked-Out &amp; Archived
        </h3>
        <div className="divide-y divide-slate-100 text-xs">
          {completed.map((visit) => {
            const v = visitors.find((x) => x.id === visit.visitorId);
            return (
              <div key={visit.id} className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <span className="font-medium text-slate-900">{v?.name}</span>
                  <span className="text-slate-500"> · {visit.badgeId} · {visit.purpose}</span>
                </div>
                <div className="font-mono tabular-nums text-slate-600">
                  {visit.durationMinutes ?? 45} min · {visit.status} · {formatShortTime(visit.actualCheckout)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ===================== HOSTS ===================== */
interface HostsViewProps {
  hosts: HostEmployee[];
  onTogglePref: (hostId: string, pref: "notifySms" | "notifyEmail" | "notifyLog") => void;
}

export function HostsView({ hosts, onTogglePref }: HostsViewProps) {
  const [query, setQuery] = useState("");
  const filtered = hosts.filter(
    (h) =>
      h.name.toLowerCase().includes(query.toLowerCase()) ||
      h.dept.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Employee Hosts &amp; Notification Routing</h2>
          <p className="text-xs text-slate-500">
            Showing {filtered.length} active hosts (enterprise directory scale: 500 employees)
          </p>
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by host or department…"
            className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
              <th className="py-2 font-medium">Employee</th>
              <th className="py-2 font-medium">Department</th>
              <th className="py-2 font-medium">Clearance</th>
              <th className="py-2 font-medium text-right">Visits Hosted</th>
              <th className="py-2 font-medium text-right">Host Risk</th>
              <th className="py-2 font-medium text-right">Alert Channels</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((h) => (
              <tr key={h.id} className="hover:bg-slate-50">
                <td className="py-2.5 pr-3">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={h.name} size="sm" tone="cobalt" />
                    <div>
                      <p className="text-xs font-medium text-slate-900">{h.name}</p>
                      <p className="text-[11px] text-slate-500">{h.email}</p>
                    </div>
                  </div>
                </td>
                <td className="py-2.5 pr-3 text-xs text-slate-700">{h.dept}</td>
                <td className="py-2.5 pr-3 text-xs font-medium text-slate-700">{h.zoneAccessLevel}</td>
                <td className="py-2.5 text-right font-mono tabular-nums text-xs text-slate-800">
                  {h.totalVisitsHosted}
                </td>
                <td
                  className={`py-2.5 text-right font-mono tabular-nums text-xs font-medium ${
                    h.riskScore >= 0.3 ? "text-amber-700" : "text-slate-600"
                  }`}
                >
                  {h.riskScore.toFixed(2)}
                </td>
                <td className="py-2.5 text-right">
                  <div className="inline-flex items-center gap-1.5 text-[11px]">
                    <button
                      onClick={() => onTogglePref(h.id, "notifySms")}
                      className={`px-2 py-1 rounded border cursor-pointer ${
                        h.notifySms
                          ? "bg-blue-50 border-blue-200 text-blue-800 font-medium"
                          : "bg-white border-slate-200 text-slate-400"
                      }`}
                    >
                      SMS
                    </button>
                    <button
                      onClick={() => onTogglePref(h.id, "notifyEmail")}
                      className={`px-2 py-1 rounded border cursor-pointer ${
                        h.notifyEmail
                          ? "bg-blue-50 border-blue-200 text-blue-800 font-medium"
                          : "bg-white border-slate-200 text-slate-400"
                      }`}
                    >
                      Email
                    </button>
                    <button
                      onClick={() => onTogglePref(h.id, "notifyLog")}
                      className={`px-2 py-1 rounded border cursor-pointer ${
                        h.notifyLog
                          ? "bg-blue-50 border-blue-200 text-blue-800 font-medium"
                          : "bg-white border-slate-200 text-slate-400"
                      }`}
                    >
                      Log
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
