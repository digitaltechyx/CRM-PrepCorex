import { NextResponse } from "next/server";
import { adminDb, adminFieldValue } from "@/lib/firebase-admin";
import {
  B_CARD_STATS_COLLECTION,
  B_CARD_STATS_DOC,
  bCardTodayKey,
} from "@/lib/b-card-stats";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const db = adminDb();
    const FieldValue = adminFieldValue();
    const ref = db.collection(B_CARD_STATS_COLLECTION).doc(B_CARD_STATS_DOC);
    const todayKey = bCardTodayKey();

    await db.runTransaction(async (tx: any) => {
      const snap = await tx.get(ref);
      const data = (snap.exists ? snap.data() || {} : {}) as Record<string, unknown>;
      const sameDay = String(data.todayKey || "") === todayKey;
      tx.set(
        ref,
        {
          totalOpens: Number(data.totalOpens || 0) + 1,
          todayOpens: sameDay ? Number(data.todayOpens || 0) + 1 : 1,
          todayKey,
          lastOpenAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    });

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    console.error("[b-card/scan]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not record card open." },
      { status: 500 }
    );
  }
}
