import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { canAccessCrm } from "@/lib/crm-access";
import {
  B_CARD_STATS_COLLECTION,
  B_CARD_STATS_DOC,
  bCardTodayKey,
  emptyBCardScanStats,
  type BCardScanStats,
} from "@/lib/b-card-stats";
import type { UserProfile } from "@/types";

export const dynamic = "force-dynamic";

function toIso(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (typeof value === "object" && value && "toDate" in value) {
    const maybe = value as { toDate?: () => Date };
    if (typeof maybe.toDate === "function") return maybe.toDate().toISOString();
  }
  return null;
}

async function requireCrmUser(request: NextRequest) {
  const header = request.headers.get("authorization") || "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  const decoded = await adminAuth().verifyIdToken(token);
  const snap = await adminDb().collection("users").doc(decoded.uid).get();
  if (!snap.exists) return null;
  const profile = { uid: decoded.uid, ...(snap.data() as object) } as UserProfile;
  return canAccessCrm(profile) ? decoded.uid : null;
}

export async function GET(request: NextRequest) {
  try {
    const uid = await requireCrmUser(request);
    if (!uid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const snap = await adminDb()
      .collection(B_CARD_STATS_COLLECTION)
      .doc(B_CARD_STATS_DOC)
      .get();

    if (!snap.exists) {
      return NextResponse.json(emptyBCardScanStats());
    }

    const data = snap.data() as Record<string, unknown>;
    const todayKey = bCardTodayKey();
    const stats: BCardScanStats = {
      totalOpens: Number(data.totalOpens || 0),
      todayOpens: String(data.todayKey || "") === todayKey ? Number(data.todayOpens || 0) : 0,
      todayKey,
      lastOpenAt: toIso(data.lastOpenAt),
    };
    return NextResponse.json(stats);
  } catch (err: unknown) {
    console.error("[b-card/stats]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not load card opens." },
      { status: 500 }
    );
  }
}
