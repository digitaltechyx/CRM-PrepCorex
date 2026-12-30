"use client";

import { useRef, useState } from "react";
import { Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  type AddressBookSeed,
  type CrmAddressContact,
  mapPrepCorexUser,
} from "@/lib/crm-address-book";
import { csvCell, csvHeaderIndex, parseCsv } from "@/lib/csv-parse";

type ImportResult = {
  created: number;
  updated: number;
  skipped: number;
};

type Props = {
  disabled?: boolean;
  contacts: CrmAddressContact[];
  upsertSeed: (
    seed: AddressBookSeed,
    working: CrmAddressContact[]
  ) => Promise<"created" | "updated" | "skipped">;
  onBusyChange?: (busy: boolean) => void;
  onImported: (result: ImportResult) => void;
  onError: (message: string) => void;
};

function seedFromRow(
  headers: string[],
  row: string[]
): { seed: AddressBookSeed | null; skipReason?: "staff" | "empty" } {
  const idx = (aliases: string[]) => csvHeaderIndex(headers, aliases);
  const uid = csvCell(row, idx(["prepcorexUserId", "uid", "userid", "user id"]));
  const role = csvCell(row, idx(["role"]));
  const rolesRaw = csvCell(row, idx(["roles"]));
  const name = csvCell(row, idx(["name", "fullname", "full name", "leadname"]));
  const company = csvCell(row, idx(["company", "companyname", "company name"]));
  const email = csvCell(row, idx(["email"]));
  const phone = csvCell(row, idx(["phone", "mobile"]));
  const address = csvCell(row, idx(["address"]));
  const city = csvCell(row, idx(["city"]));
  const state = csvCell(row, idx(["state"]));
  const zip = csvCell(row, idx(["zip", "zipcode", "zip code", "postal"]));
  const country = csvCell(row, idx(["country"]));
  const clientId = csvCell(row, idx(["clientId", "client id"]));
  const status = csvCell(row, idx(["status"]));
  const notes = csvCell(row, idx(["notes", "note"]));

  if (uid) {
    const mapped = mapPrepCorexUser(uid, {
      name,
      companyName: company,
      email,
      phone,
      address,
      city,
      state,
      zipCode: zip,
      country,
      clientId,
      status,
      role: role || "user",
      roles: rolesRaw
        ? rolesRaw.split(/[|,]/).map((value) => value.trim()).filter(Boolean)
        : undefined,
    });
    if (!mapped.ok) {
      return { seed: null, skipReason: mapped.reason === "non_client" ? "staff" : "empty" };
    }
    return {
      seed: {
        ...mapped.seed,
        notes: notes || mapped.seed.notes,
      },
    };
  }

  if (!name && !email && !phone) return { seed: null, skipReason: "empty" };
  return {
    seed: {
      fullName: name || company || email || phone,
      company: company || undefined,
      email: email || undefined,
      phone: phone || undefined,
      address: address || undefined,
      city: city || undefined,
      state: state || undefined,
      zip: zip || undefined,
      country: country || undefined,
      notes: notes || undefined,
      source: "manual",
    },
  };
}

export function AddressBookCsvImportButton({
  disabled,
  contacts,
  upsertSeed,
  onBusyChange,
  onImported,
  onError,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    onBusyChange?.(true);
    try {
      const rows = parseCsv(await file.text());
      if (rows.length < 2) {
        onError("CSV needs a header row and at least one data row.");
        return;
      }
      const headers = rows[0];
      const hasName =
        csvHeaderIndex(headers, ["name", "fullname", "full name", "leadname", "email", "phone"]) >= 0;
      if (!hasName) {
        onError('CSV needs a name, email, or phone column. PrepCorex "Export users" files already include these.');
        return;
      }

      const working = [...contacts];
      let created = 0;
      let updated = 0;
      let skipped = 0;
      for (let i = 1; i < rows.length; i++) {
        const mapped = seedFromRow(headers, rows[i]);
        if (!mapped.seed) {
          skipped += 1;
          continue;
        }
        const result = await upsertSeed(mapped.seed, working);
        if (result === "created") created += 1;
        else if (result === "updated") updated += 1;
        else skipped += 1;
      }
      onImported({ created, updated, skipped });
    } catch (error) {
      onError(error instanceof Error ? error.message : "Could not read that CSV file.");
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(event) => void onFile(event)}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || busy}
        onClick={() => inputRef.current?.click()}
        title="Import a PrepCorex user export or contact CSV into the address book"
      >
        {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
        Import
      </Button>
    </>
  );
}
