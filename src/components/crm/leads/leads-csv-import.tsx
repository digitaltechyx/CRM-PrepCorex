"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useCrmLeads } from "@/contexts/crm-leads-context";
import { useToast } from "@/hooks/use-toast";
import { getContactMatchKey } from "@/lib/crm-address-book";
import type { LeadStatus, PlatformSource } from "@/lib/crm-lead-schema";
import { csvCell, csvHeaderIndex, parseCsv } from "@/lib/csv-parse";
import { Upload, Loader2 } from "lucide-react";

function mapSource(raw: string): PlatformSource {
  const s = raw.trim().toLowerCase();
  if (s.includes("linkedin")) return "linkedin";
  if (s.includes("amazon")) return "amazon";
  if (s.includes("facebook")) return "facebook";
  if (s.includes("whatsapp")) return "whatsapp";
  if (s.includes("website")) return "website";
  if (s.includes("email")) return "email";
  return "other";
}

function mapStatus(raw: string): LeadStatus | undefined {
  const s = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!s) return undefined;
  return s;
}

/** Upload a CSV of leads into the pipeline. Expected columns: name, email, phone, source, notes. */
export function LeadsCsvImportButton() {
  const inputRef = useRef<HTMLInputElement>(null);
  const { createLead, leads, loading: leadsLoading } = useCrmLeads();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (leadsLoading) {
      toast({
        variant: "destructive",
        title: "Leads are still loading",
        description: "Wait a moment, then try the import again.",
      });
      return;
    }
    setBusy(true);
    let ok = 0;
    let fail = 0;
    let skipped = 0;
    const existingKeys = new Set(
      leads.map((l) =>
        getContactMatchKey({ fullName: l.leadName, email: l.email, phone: l.phone })
      )
    );
    const seenInFile = new Set<string>();
    try {
      const rows = parseCsv(await file.text());
      if (rows.length < 2) {
        toast({ variant: "destructive", title: "CSV needs a header row and at least one data row" });
        return;
      }
      const headers = rows[0];
      const iName = csvHeaderIndex(headers, ["name", "leadname", "lead name", "fullname", "full name"]);
      const iEmail = csvHeaderIndex(headers, ["email"]);
      const iPhone = csvHeaderIndex(headers, ["phone", "mobile"]);
      const iSource = csvHeaderIndex(headers, ["source", "platform", "platformsource"]);
      const iNotes = csvHeaderIndex(headers, ["notes", "note"]);
      const iCompany = csvHeaderIndex(headers, ["company", "companyname"]);
      const iCountry = csvHeaderIndex(headers, ["country"]);
      const iStatus = csvHeaderIndex(headers, ["status", "pipeline"]);
      const iWebsite = csvHeaderIndex(headers, ["website", "websiteurl", "url"]);
      if (iName < 0) {
        toast({ variant: "destructive", title: 'Missing "name" column in CSV header' });
        return;
      }
      for (let r = 1; r < rows.length; r++) {
        const cells = rows[r];
        const name = csvCell(cells, iName);
        if (!name) continue;
        const email = csvCell(cells, iEmail);
        const phone = csvCell(cells, iPhone);
        const sourceRaw = csvCell(cells, iSource);
        const notes = csvCell(cells, iNotes);
        const company = csvCell(cells, iCompany);
        const country = csvCell(cells, iCountry);
        const status = mapStatus(csvCell(cells, iStatus));
        const websiteUrl = csvCell(cells, iWebsite);
        const dedupeKey = getContactMatchKey({
          fullName: name,
          email: email || undefined,
          phone: phone || undefined,
        });
        if (existingKeys.has(dedupeKey) || seenInFile.has(dedupeKey)) {
          skipped++;
          continue;
        }
        seenInFile.add(dedupeKey);
        try {
          await createLead({
            leadName: name,
            company: company || undefined,
            email: email || undefined,
            phone: phone || undefined,
            websiteUrl: websiteUrl || undefined,
            platformSource: mapSource(sourceRaw),
            country: country || undefined,
            notes: notes || undefined,
            status,
          });
          existingKeys.add(dedupeKey);
          ok++;
        } catch {
          fail++;
        }
      }
      const parts = [`${ok} added`];
      if (skipped) parts.push(`${skipped} skipped (already in CRM or duplicate row)`);
      if (fail) parts.push(`${fail} failed`);
      toast({
        title: "Import finished",
        description: parts.join(" · "),
      });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Could not read file",
        description: err instanceof Error ? err.message : "",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={onFile} />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-1.5 rounded-xl border-border/80 bg-background/80 shadow-sm transition hover:border-primary/30 hover:bg-primary/5 hover:shadow"
        disabled={busy || leadsLoading}
        onClick={() => inputRef.current?.click()}
        title="Import leads from a CSV file into the pipeline"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        Import
      </Button>
    </>
  );
}
