"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  collection,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  QrCode,
  RefreshCcw,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { db } from "@/lib/firebase";
import { useAuth } from "@/hooks/use-auth";
import { B_CARD_PROFILE, bCardWhatsAppUrl } from "@/lib/b-card-profile";
import { downloadOfflineBCardPage } from "@/lib/b-card-offline-html";
import { emptyBCardScanStats, type BCardScanStats } from "@/lib/b-card-stats";
import {
  contactMatchesQuery,
  isSpamContact,
  type CrmAddressContact,
} from "@/lib/crm-address-book";
import { ConvertContactToLeadDialog } from "@/components/crm/address-book/convert-contact-to-lead-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import "./b-card-dashboard.css";

type DateFilter = "all" | "today" | "week" | "month";
type DetailFilter = "all" | "email" | "phone" | "company" | "incomplete";
type SortFilter = "newest" | "name" | "company";

const CONTACTS_PER_PAGE = 10;

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === "object" && value && "toDate" in value) {
    const maybe = value as { toDate?: () => Date };
    if (typeof maybe.toDate === "function") return maybe.toDate();
  }
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

function formatWhen(value: unknown): string {
  const date = toDate(value);
  if (!date) return "Recently";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "BC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function startOfToday(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(value);
      return;
    }
    let frame = 0;
    let start: number | null = null;
    const duration = 680;
    const tick = (now: number) => {
      if (start == null) start = now;
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setShown(Math.round(value * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <>{shown}</>;
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function BCardDashboard() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [contacts, setContacts] = useState<CrmAddressContact[]>([]);
  const [stats, setStats] = useState<BCardScanStats>(emptyBCardScanStats());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [detailFilter, setDetailFilter] = useState<DetailFilter>("all");
  const [sortFilter, setSortFilter] = useState<SortFilter>("newest");
  const [companyFilter, setCompanyFilter] = useState("");
  const [page, setPage] = useState(1);
  const [cardUrl, setCardUrl] = useState("https://crm.prepservicesfba.com/b-card");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [convertContacts, setConvertContacts] = useState<CrmAddressContact[]>([]);
  const [convertOpen, setConvertOpen] = useState(false);
  const [downloadingOffline, setDownloadingOffline] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const snap = await getDocs(
        query(collection(db, "crm_contacts"), where("source", "==", "b_card"))
      );
      const rows = snap.docs
        .map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<CrmAddressContact, "id">),
        }))
        .filter((contact) => !isSpamContact(contact));
      setContacts(rows);

      if (user) {
        const token = await user.getIdToken();
        const statsRes = await fetch("/api/b-card/stats", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (statsRes.ok) {
          setStats((await statsRes.json()) as BCardScanStats);
        }
      }
    } catch (err) {
      console.error("[b-card dashboard]", err);
      setError(err instanceof Error ? err.message : "Could not load B-Card contacts.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const url = `${window.location.origin}/b-card`;
    setCardUrl(url);
    void QRCode.toDataURL(url, {
      width: 280,
      margin: 1,
      color: { dark: "#0b1220", light: "#ffffff" },
    }).then(setQrDataUrl);
  }, []);

  const todayContactsSaved = useMemo(() => {
    const todayStart = startOfToday();
    return contacts.filter((contact) => {
      const savedAt = toDate(contact.createdAt) || toDate(contact.updatedAt);
      return (savedAt?.getTime() || 0) >= todayStart;
    }).length;
  }, [contacts]);

  const filtered = useMemo(() => {
    const todayStart = startOfToday();
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const monthAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const companyQuery = companyFilter.trim().toLowerCase();

    const rows = contacts.filter((contact) => {
      if (!contactMatchesQuery(contact, search)) return false;
      if (companyQuery && !String(contact.company || "").toLowerCase().includes(companyQuery)) {
        return false;
      }
      const when = toDate(contact.updatedAt) || toDate(contact.createdAt);
      const time = when?.getTime() || 0;
      if (dateFilter === "today" && time < todayStart) return false;
      if (dateFilter === "week" && time < weekAgo) return false;
      if (dateFilter === "month" && time < monthAgo) return false;
      if (detailFilter === "email" && !contact.email) return false;
      if (detailFilter === "phone" && !(contact.phone || contact.whatsappId)) return false;
      if (detailFilter === "company" && !contact.company) return false;
      if (detailFilter === "incomplete" && contact.email && (contact.phone || contact.whatsappId)) {
        return false;
      }
      return true;
    });

    return rows.sort((a, b) => {
      if (sortFilter === "name") {
        return String(a.fullName || "").localeCompare(String(b.fullName || ""));
      }
      if (sortFilter === "company") {
        return String(a.company || "").localeCompare(String(b.company || ""));
      }
      const aTime = toDate(a.updatedAt)?.getTime() || toDate(a.createdAt)?.getTime() || 0;
      const bTime = toDate(b.updatedAt)?.getTime() || toDate(b.createdAt)?.getTime() || 0;
      return bTime - aTime;
    });
  }, [contacts, search, dateFilter, detailFilter, sortFilter, companyFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / CONTACTS_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * CONTACTS_PER_PAGE;
  const pagedContacts = filtered.slice(pageStart, pageStart + CONTACTS_PER_PAGE);

  useEffect(() => {
    setPage(1);
  }, [search, dateFilter, detailFilter, sortFilter, companyFilter]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  async function copyCardUrl() {
    try {
      await navigator.clipboard.writeText(cardUrl);
      toast({ title: "Card link copied", description: cardUrl });
    } catch {
      toast({ variant: "destructive", title: "Could not copy the card link." });
    }
  }

  function downloadQr() {
    if (!qrDataUrl) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = "prepcorex-b-card-qr.png";
    link.click();
  }

  async function downloadOfflineCard() {
    if (downloadingOffline) return;
    setDownloadingOffline(true);
    try {
      await downloadOfflineBCardPage(cardUrl);
      toast({
        title: "Offline card downloaded",
        description: "Open the HTML file anytime, even without internet.",
      });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Could not download offline card",
        description: err instanceof Error ? err.message : "Try again.",
      });
    } finally {
      setDownloadingOffline(false);
    }
  }

  function exportFilteredCsv() {
    if (filtered.length === 0) {
      toast({ variant: "destructive", title: "No contacts to export." });
      return;
    }
    const header = ["Name", "Company", "Email", "Phone", "Notes", "Updated"];
    const lines = [
      header.join(","),
      ...filtered.map((contact) =>
        [
          csvEscape(contact.fullName || ""),
          csvEscape(contact.company || ""),
          csvEscape(contact.email || ""),
          csvEscape(contact.phone || contact.whatsappId || ""),
          csvEscape(contact.notes || ""),
          csvEscape(formatWhen(contact.updatedAt || contact.createdAt)),
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = "b-card-contacts.csv";
    link.click();
    URL.revokeObjectURL(href);
  }

  function onSpotMove(event: React.MouseEvent<HTMLElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
  }

  const previewHref = "/b-card?from=preview";

  return (
    <div className="bcard-dash bcard-dash-grid relative -mx-3 -mt-3 overflow-hidden rounded-none sm:-mx-4 sm:-mt-4 md:-mx-6 md:-mt-6 md:rounded-2xl">
      <div className="bcard-orb bcard-orb-a" aria-hidden />
      <div className="bcard-orb bcard-orb-b" aria-hidden />

      <div className="relative space-y-6 p-4 sm:p-6 md:p-8">
        <header className="bcard-rise flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-orange-200">
              <QrCode className="h-3.5 w-3.5" />
              Business card
            </div>
            <h1 className="font-headline text-3xl font-bold tracking-tight md:text-4xl">
              B-Card dashboard
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-300 md:text-base">
              Track card opens, filter saved contacts, and follow up from one place.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
              onClick={() => void loadDashboard()}
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
              Refresh
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
              onClick={() => void downloadOfflineCard()}
              disabled={downloadingOffline}
            >
              {downloadingOffline ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Download offline card
            </Button>
            <Button asChild className="bg-[#ff4d12] text-white hover:bg-[#e03d00]">
              <a href={previewHref} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" />
                Open live card
              </a>
            </Button>
          </div>
        </header>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Open today",
              value: stats.todayOpens,
              hint: "Public card opens today, New York time",
            },
            {
              label: "Today contact saved",
              value: todayContactsSaved,
              hint: "B-Card contacts saved today",
            },
            {
              label: "Total contact saved",
              value: contacts.length,
              hint: "All B-Card contacts saved",
            },
            {
              label: "Showing now",
              value: filtered.length,
              hint: "Contacts matching the filters",
            },
          ].map((stat, index) => (
            <article
              key={stat.label}
              className="bcard-rise bcard-spot rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-md"
              style={{ animationDelay: `${index * 60}ms` }}
              onMouseMove={onSpotMove}
            >
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{stat.label}</p>
              <p className="mt-2 font-headline text-3xl font-bold">
                {loading ? "—" : <CountUp value={stat.value} />}
              </p>
              <p className="mt-1 text-xs text-slate-400">{stat.hint}</p>
            </article>
          ))}
        </section>

        <p className="text-xs text-slate-400">
          Last card open: {stats.lastOpenAt ? formatWhen(stats.lastOpenAt) : "No opens recorded yet"}
        </p>

        <section className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_320px]">
          <div className="bcard-rise space-y-4 rounded-3xl border border-white/10 bg-white/[0.04] p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="font-headline text-xl font-semibold">Card contacts</h2>
                <p className="text-sm text-slate-400">
                  Search, filter, export, then call, WhatsApp, email, or convert to a lead.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                onClick={exportFilteredCsv}
              >
                <Download className="h-4 w-4" />
                Export filtered
              </Button>
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              <div className="relative xl:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search name, email, phone..."
                  className="border-white/10 bg-black/20 pl-9 text-white placeholder:text-slate-500"
                />
              </div>
              <Select value={dateFilter} onValueChange={(value) => setDateFilter(value as DateFilter)}>
                <SelectTrigger className="border-white/10 bg-black/20 text-white">
                  <SelectValue placeholder="Date" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any date</SelectItem>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="week">Last 7 days</SelectItem>
                  <SelectItem value="month">Last 30 days</SelectItem>
                </SelectContent>
              </Select>
              <Select value={detailFilter} onValueChange={(value) => setDetailFilter(value as DetailFilter)}>
                <SelectTrigger className="border-white/10 bg-black/20 text-white">
                  <SelectValue placeholder="Details" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All details</SelectItem>
                  <SelectItem value="email">Has email</SelectItem>
                  <SelectItem value="phone">Has phone</SelectItem>
                  <SelectItem value="company">Has company</SelectItem>
                  <SelectItem value="incomplete">Missing email or phone</SelectItem>
                </SelectContent>
              </Select>
              <Select value={sortFilter} onValueChange={(value) => setSortFilter(value as SortFilter)}>
                <SelectTrigger className="border-white/10 bg-black/20 text-white">
                  <SelectValue placeholder="Sort" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest first</SelectItem>
                  <SelectItem value="name">Name A-Z</SelectItem>
                  <SelectItem value="company">Company A-Z</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Input
              value={companyFilter}
              onChange={(event) => setCompanyFilter(event.target.value)}
              placeholder="Filter by company..."
              className="border-white/10 bg-black/20 text-white placeholder:text-slate-500"
            />

            {error ? (
              <div className="rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-100">
                {error}
              </div>
            ) : null}

            {loading ? (
              <div className="flex justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-orange-300" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 px-5 py-12 text-center">
                <Users className="mx-auto h-8 w-8 text-slate-500" />
                <p className="mt-3 font-medium">No contacts match these filters</p>
                <p className="mt-1 text-sm text-slate-400">
                  Clear a filter, or wait for someone to share their details from the card.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
              <div className="overflow-hidden rounded-2xl border border-white/10">
                <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,0.9fr)_140px_168px] gap-3 border-b border-white/10 bg-white/[0.04] px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400 lg:grid">
                  <span>Contact</span>
                  <span>Email</span>
                  <span>Phone</span>
                  <span>Saved</span>
                  <span className="text-right">Actions</span>
                </div>
                <ul className="divide-y divide-white/10">
                  {pagedContacts.map((contact) => {
                    const phone = (contact.phone || contact.whatsappId || "").trim();
                    return (
                      <li
                        key={contact.id}
                        className="grid gap-3 bg-[#101826]/80 px-4 py-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,0.9fr)_140px_168px] lg:items-center"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff7a2f] to-[#e03d00] text-sm font-bold">
                            {initials(contact.fullName || "B-Card")}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{contact.fullName || "Unnamed"}</p>
                            <p className="truncate text-sm text-slate-400">
                              {contact.company || "No company"}
                            </p>
                            {contact.notes ? (
                              <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{contact.notes}</p>
                            ) : null}
                          </div>
                        </div>
                        <p className="truncate text-sm text-slate-300">{contact.email || "No email"}</p>
                        <p className="text-sm text-slate-300">{phone || "No phone"}</p>
                        <p className="text-xs text-slate-500">{formatWhen(contact.updatedAt || contact.createdAt)}</p>
                        <div className="flex justify-start gap-1.5 lg:justify-end">
                          {phone ? (
                            <>
                              <Button size="icon" variant="ghost" className="h-8 w-8 text-white hover:bg-white/10" asChild>
                                <a href={`tel:${phone}`} aria-label={`Call ${contact.fullName}`}>
                                  <Phone className="h-4 w-4" />
                                </a>
                              </Button>
                              <Button size="icon" variant="ghost" className="h-8 w-8 text-white hover:bg-white/10" asChild>
                                <a
                                  href={`https://wa.me/${phone.replace(/\D/g, "")}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  aria-label={`WhatsApp ${contact.fullName}`}
                                >
                                  <MessageCircle className="h-4 w-4" />
                                </a>
                              </Button>
                            </>
                          ) : null}
                          {contact.email ? (
                            <Button size="icon" variant="ghost" className="h-8 w-8 text-white hover:bg-white/10" asChild>
                              <a href={`mailto:${contact.email}`} aria-label={`Email ${contact.fullName}`}>
                                <Mail className="h-4 w-4" />
                              </a>
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                            onClick={() => {
                              setConvertContacts([contact]);
                              setConvertOpen(true);
                            }}
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Lead
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-slate-400">
                  Showing {pageStart + 1}-{Math.min(pageStart + CONTACTS_PER_PAGE, filtered.length)} of {filtered.length}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                    disabled={currentPage <= 1}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>
                  <span className="min-w-[4.5rem] text-center text-xs text-slate-300">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                    onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                    disabled={currentPage >= totalPages}
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              </div>
            )}
          </div>

          <aside className="bcard-rise space-y-4">
            <div className="bcard-shine rounded-3xl border border-white/10 bg-white/[0.04] p-4">
              <div className="flex items-center gap-3">
                <img
                  src={B_CARD_PROFILE.photoSrc}
                  alt={B_CARD_PROFILE.name}
                  className="h-14 w-14 rounded-2xl object-cover object-top"
                />
                <div className="min-w-0">
                  <p className="truncate font-semibold">{B_CARD_PROFILE.name}</p>
                  <p className="truncate text-sm text-orange-200">{B_CARD_PROFILE.title}</p>
                  <p className="truncate text-xs text-slate-400">{B_CARD_PROFILE.company}</p>
                </div>
              </div>
              <div className="mt-4 flex justify-center">
                <div className="bcard-phone">
                  <div className="bcard-phone-screen">
                    <img
                      src={B_CARD_PROFILE.heroBadgeSrc}
                      alt=""
                      className="h-16 w-full object-cover"
                    />
                    <img
                      src={B_CARD_PROFILE.photoSrc}
                      alt={B_CARD_PROFILE.name}
                      className="mx-auto -mt-8 h-20 w-20 rounded-full object-cover object-top ring-4 ring-white"
                    />
                    <p className="mt-3 text-center text-lg font-bold text-slate-900">{B_CARD_PROFILE.name}</p>
                    <p className="text-center text-xs font-semibold text-[#ff4d12]">{B_CARD_PROFILE.title}</p>
                    <p className="mt-1 text-center text-[11px] text-slate-500">{B_CARD_PROFILE.company}</p>
                    <p className="mt-4 text-center text-sm font-semibold text-slate-700">{B_CARD_PROFILE.phoneDisplay}</p>
                    <p className="text-center text-xs text-slate-500">{B_CARD_PROFILE.email}</p>
                    <a
                      href={previewHref}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#ff4d12] text-sm font-semibold text-white"
                    >
                      Open live card
                    </a>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Share the card</p>
              <p className="mt-2 break-all text-sm text-slate-200">{cardUrl}</p>
              <div className="mt-4 flex justify-center rounded-2xl bg-white p-3">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="QR code for the digital business card" className="h-40 w-40" />
                ) : (
                  <div className="flex h-40 w-40 items-center justify-center">
                    <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
                  </div>
                )}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                  onClick={() => void copyCardUrl()}
                >
                  <Copy className="h-4 w-4" />
                  Copy link
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                  onClick={downloadQr}
                  disabled={!qrDataUrl}
                >
                  <Download className="h-4 w-4" />
                  Save QR
                </Button>
              </div>
              <Button
                type="button"
                className="mt-2 w-full bg-[#ff4d12] text-white hover:bg-[#e03d00]"
                onClick={() => void downloadOfflineCard()}
                disabled={downloadingOffline}
              >
                {downloadingOffline ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                Download offline card
              </Button>
              <Button asChild variant="ghost" className="mt-2 w-full text-slate-200 hover:bg-white/10 hover:text-white">
                <Link href="/dashboard/contacts">Open full address book</Link>
              </Button>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                Your WhatsApp:{" "}
                <a className="text-teal-300 underline-offset-2 hover:underline" href={bCardWhatsAppUrl()} target="_blank" rel="noreferrer">
                  {B_CARD_PROFILE.phoneDisplay}
                </a>
              </p>
            </div>
          </aside>
        </section>
      </div>

      <ConvertContactToLeadDialog
        open={convertOpen}
        onOpenChange={(open) => {
          setConvertOpen(open);
          if (!open) setConvertContacts([]);
        }}
        contacts={convertContacts}
      />
    </div>
  );
}
