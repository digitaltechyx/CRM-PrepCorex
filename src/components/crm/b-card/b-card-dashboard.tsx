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
import { B_CARD_PROFILE, bCardWhatsAppUrl } from "@/lib/b-card-profile";
import {
  contactMatchesQuery,
  isSpamContact,
  type CrmAddressContact,
} from "@/lib/crm-address-book";
import { ConvertContactToLeadDialog } from "@/components/crm/address-book/convert-contact-to-lead-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import "./b-card-dashboard.css";

type ContactKind = "all" | "shared" | "scanned";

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

function isSharedFromOurCard(contact: CrmAddressContact): boolean {
  const notes = String(contact.notes || "").toLowerCase();
  return (
    contact.createdBy === "digital_b_card" ||
    notes.includes("shared from digital b-card") ||
    notes.includes("digital b-card")
  );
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

export function BCardDashboard() {
  const { toast } = useToast();
  const [contacts, setContacts] = useState<CrmAddressContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<ContactKind>("all");
  const [cardUrl, setCardUrl] = useState("https://crm.prepservicesfba.com/b-card");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [convertContacts, setConvertContacts] = useState<CrmAddressContact[]>([]);
  const [convertOpen, setConvertOpen] = useState(false);

  const loadContacts = useCallback(async () => {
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
        .filter((contact) => !isSpamContact(contact))
        .sort((a, b) => {
          const aTime = toDate(a.updatedAt)?.getTime() || toDate(a.createdAt)?.getTime() || 0;
          const bTime = toDate(b.updatedAt)?.getTime() || toDate(b.createdAt)?.getTime() || 0;
          return bTime - aTime;
        });
      setContacts(rows);
    } catch (err) {
      console.error("[b-card dashboard]", err);
      setError(err instanceof Error ? err.message : "Could not load B-Card contacts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadContacts();
  }, [loadContacts]);

  useEffect(() => {
    const url = `${window.location.origin}/b-card`;
    setCardUrl(url);
    void QRCode.toDataURL(url, {
      width: 280,
      margin: 1,
      color: { dark: "#0b1220", light: "#ffffff" },
    }).then(setQrDataUrl);
  }, []);

  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const sharedCount = contacts.filter(isSharedFromOurCard).length;
  const weekCount = contacts.filter((contact) => {
    const when = toDate(contact.updatedAt) || toDate(contact.createdAt);
    return when ? when.getTime() >= weekAgo : false;
  }).length;
  const withPhone = contacts.filter((contact) => Boolean(contact.phone)).length;

  const filtered = useMemo(() => {
    return contacts.filter((contact) => {
      if (kind === "shared" && !isSharedFromOurCard(contact)) return false;
      if (kind === "scanned" && isSharedFromOurCard(contact)) return false;
      return contactMatchesQuery(contact, search);
    });
  }, [contacts, kind, search]);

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

  function onSpotMove(event: React.MouseEvent<HTMLElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
  }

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
              Share {B_CARD_PROFILE.name}&apos;s live card, then review every contact that came in
              from the card or a B-Card scan.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
              onClick={() => void loadContacts()}
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
              Refresh
            </Button>
            <Button asChild className="bg-[#ff4d12] text-white hover:bg-[#e03d00]">
              <a href="/b-card" target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" />
                Open live card
              </a>
            </Button>
          </div>
        </header>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "B-Card contacts", value: contacts.length, hint: "Saved in address book" },
            { label: "Shared from card", value: sharedCount, hint: "Visitor filled the form" },
            { label: "New this week", value: weekCount, hint: "Updated in the last 7 days" },
            { label: "With phone", value: withPhone, hint: "Ready to call or WhatsApp" },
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

        <section className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_320px]">
          <div className="bcard-rise space-y-4 rounded-3xl border border-white/10 bg-white/[0.04] p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="font-headline text-xl font-semibold">Card contacts</h2>
                <p className="text-sm text-slate-400">
                  These are the same B-Card contacts as Address book, shown here only.
                </p>
              </div>
              <div className="relative w-full lg:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search name, email, phone..."
                  className="border-white/10 bg-black/20 pl-9 text-white placeholder:text-slate-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["all", "All B-Card"],
                  ["shared", "Shared from your card"],
                  ["scanned", "Scanned cards"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setKind(id)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                    kind === id
                      ? "border-orange-400/40 bg-orange-500/20 text-orange-100"
                      : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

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
                <p className="mt-3 font-medium">No B-Card contacts yet</p>
                <p className="mt-1 text-sm text-slate-400">
                  When someone opens the card and taps Share your contact, they appear here.
                </p>
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {filtered.map((contact, index) => {
                  const phone = (contact.phone || contact.whatsappId || "").trim();
                  const shared = isSharedFromOurCard(contact);
                  return (
                    <article
                      key={contact.id}
                      className="bcard-rise bcard-spot rounded-2xl border border-white/10 bg-[#101826]/80 p-4"
                      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
                      onMouseMove={onSpotMove}
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff7a2f] to-[#e03d00] text-sm font-bold">
                          {initials(contact.fullName || "B-Card")}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate font-semibold">{contact.fullName || "Unnamed"}</h3>
                            <Badge className="border-0 bg-white/10 text-[10px] text-orange-100 hover:bg-white/10">
                              {shared ? "Shared from card" : "Scanned card"}
                            </Badge>
                          </div>
                          <p className="truncate text-sm text-slate-400">
                            {contact.company || "No company"}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 space-y-1 text-sm text-slate-300">
                        <p className="truncate">{contact.email || "No email"}</p>
                        <p>{phone || "No phone"}</p>
                        {contact.notes ? (
                          <p className="line-clamp-2 text-xs text-slate-500">{contact.notes}</p>
                        ) : null}
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <p className="text-[11px] text-slate-500">{formatWhen(contact.updatedAt || contact.createdAt)}</p>
                        <div className="flex gap-1.5">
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
                      </div>
                    </article>
                  );
                })}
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
                      href="/b-card"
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
