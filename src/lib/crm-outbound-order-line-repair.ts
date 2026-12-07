"use client";

import { format } from "date-fns";
import { doc, getDoc, serverTimestamp, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { buildPrepcorexOrderOpenUrl } from "@/lib/prepcorex-order-open";

async function relinkPrepcorexOutboundDocs(input: {
  clientUserId: string;
  invoiceId: string;
  orderIds: string[];
  shippedIds: string[];
}): Promise<void> {
  const uid = String(input.clientUserId || "").trim();
  const invoiceId = String(input.invoiceId || "").trim();
  if (!uid || !invoiceId) return;
  const linkFields = {
    invoiceStatus: "crm_draft",
    crmExternalInvoiceId: invoiceId,
    crmDraftSyncedAt: serverTimestamp(),
  };
  const batch = writeBatch(db);
  let ops = 0;
  for (const shippedId of input.shippedIds) {
    const id = String(shippedId || "").trim();
    if (!id) continue;
    const ref = doc(db, `users/${uid}/shipped`, id);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) continue;
      batch.update(ref, linkFields);
      ops += 1;
    } catch {
      /* skip */
    }
  }
  for (const orderId of input.orderIds) {
    const id = String(orderId || "").trim();
    if (!id) continue;
    const ref = doc(db, `users/${uid}/shipmentRequests`, id);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) continue;
      batch.update(ref, linkFields);
      ops += 1;
    } catch {
      /* skip */
    }
  }
  if (ops > 0) await batch.commit();
}

function money(n: unknown): number {
  const v = Number(n);
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : 0;
}

function newLineId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `line_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/** One-time: old CRM labels used dd/MM/yyyy in Order … Dated/Requested … text. */
function swapDayMonthInRequestedDescription(description: string): string {
  return String(description || "").replace(
    /^(Order\s+[A-Za-z0-9_-]+)\s*(?:·|\n)\s*(?:Requested|Dated)\s+(\d{2})\/(\d{2})\/(\d{4})\s*$/i,
    (_full, order: string, dd: string, mm: string, yyyy: string) =>
      `${order}\nDated ${mm}/${dd}/${yyyy}`
  );
}

function formatShipDate(value: unknown): string {
  if (value && typeof value === "object") {
    if (typeof (value as { toDate?: () => Date }).toDate === "function") {
      const d = (value as { toDate: () => Date }).toDate();
      if (d instanceof Date && !Number.isNaN(d.getTime())) return format(d, "MM/dd/yyyy");
    }
    const seconds = Number((value as { seconds?: number }).seconds || 0);
    if (seconds > 0) return format(new Date(seconds * 1000), "MM/dd/yyyy");
  }
  if (typeof value === "string" && value.trim()) {
    const raw = value.trim();
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
    if (iso) {
      return format(
        new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0),
        "MM/dd/yyyy"
      );
    }
    // Do not trust ambiguous dd/MM vs MM/dd slash strings.
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) {
      const d = new Date(raw);
      if (!Number.isNaN(d.getTime())) return format(d, "MM/dd/yyyy");
    }
  }
  return "";
}

function orderLineSourceKey(orderNumber: string): string {
  return `request:${String(orderNumber || "").trim()}:order`;
}

function isLegacyDetailKey(sourceKey: string, orderNumber: string): boolean {
  const key = String(sourceKey || "").trim();
  const order = String(orderNumber || "").trim();
  if (!key || !order) return false;
  return key.startsWith(`request:${order}:`) && key !== orderLineSourceKey(order);
}

function isOrderDescription(description: unknown): boolean {
  return /^Order\s+[A-Za-z0-9_-]+/i.test(String(description || "").trim());
}

function formatOrderDescription(orderNumber: string, requestedDate?: string): string {
  const order = String(orderNumber || "").trim();
  if (!order) return "";
  const dated = String(requestedDate || "").trim();
  return dated ? `Order ${order}\nDated ${dated}` : `Order ${order}`;
}

/** Display helper: put date under Order id (legacy · / "Requested" → "Dated"). */
export function displayCrmOrderLineDescription(description: string): string {
  return String(description || "")
    .replace(
      /^(Order\s+[A-Za-z0-9_-]+)\s*·\s*((?:Requested|Dated)\s+\d{2}\/\d{2}\/\d{4})\s*$/i,
      "$1\n$2"
    )
    // Any stored Order … Requested … label should read Dated in CRM UI.
    .replace(/\bRequested\b/gi, "Dated");
}

async function loadShipmentRequest(
  clientUserId: string,
  orderId: string
): Promise<Record<string, unknown> | null> {
  const uid = String(clientUserId || "").trim();
  const id = String(orderId || "").trim();
  if (!uid || !id) return null;
  try {
    const snap = await getDoc(doc(db, `users/${uid}/shipmentRequests`, id));
    if (!snap.exists()) return null;
    return (snap.data() || {}) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function resolveRequestedDate(clientUserId: string, orderId: string): Promise<string> {
  const data = await loadShipmentRequest(clientUserId, orderId);
  if (!data) return "";
  // Requested = when the client submitted (requestedAt); ship date is request.date.
  return formatShipDate(data.requestedAt ?? data.date ?? data.createdAt);
}

/** Match PrepCorex shipment details: products (qty×price) + billed/additional services. */
function computeRequestGrandTotal(data: Record<string, unknown> | null): number {
  if (!data) return 0;
  const shipments = Array.isArray(data.shipments) ? (data.shipments as any[]) : [];
  let products = 0;
  for (const s of shipments) {
    if (s?.warehouseLineRemoved) continue;
    products += Number(s?.quantity || 0) * Number(s?.unitPrice || 0);
  }
  let services = 0;
  const billed = Array.isArray(data.adminInvoiceServices)
    ? (data.adminInvoiceServices as any[])
    : [];
  for (const line of billed) {
    services += Number(line?.quantity || 0) * Number(line?.unitPrice || 0);
  }
  if (services <= 0) {
    const add = (data.adminAdditionalServices || data.additionalServices) as
      | { total?: unknown }
      | undefined;
    services = Number(add?.total || 0);
  }
  return money(products + services);
}

/**
 * Convert old CRM per-SKU / service breakdown rows into one Order … line per outbound.
 * Also one-time flips Requested dates from dd/MM/yyyy → MM/dd/yyyy.
 */
export async function collapseLegacyCrmInvoiceItemsToOrderLines(
  externalInvoiceId: string
): Promise<{ repaired: boolean; orderCount: number }> {
  const invoiceId = String(externalInvoiceId || "").trim();
  if (!invoiceId) return { repaired: false, orderCount: 0 };

  const ref = doc(db, "external_invoices", invoiceId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return { repaired: false, orderCount: 0 };

  const data = snap.data() || {};
  const clientUserId = String(data.prepcorexClientUserId || "").trim();
  let nextItems: any[] = Array.isArray(data.items) ? [...(data.items as any[])] : [];
  if (nextItems.length === 0) return { repaired: false, orderCount: 0 };

  const orderIds = new Set<string>();
  for (const id of Array.isArray(data.prepcorexShipmentRequestIds)
    ? (data.prepcorexShipmentRequestIds as unknown[])
    : []) {
    const v = String(id || "").trim();
    if (v) orderIds.add(v);
  }
  for (const it of nextItems) {
    const keyMatch = /^request:([^:]+):/.exec(String(it?.sourceKey || "").trim());
    if (keyMatch?.[1]) orderIds.add(keyMatch[1]);
    const on = String(it?.orderNumber || "").trim();
    if (on) orderIds.add(on);
  }

  let changed = false;
  let orderCount = 0;
  const needsLegacyDateSwap =
    String(data.lastPrepcorexOrderLineDateFormat || "").trim() !== "MM/dd/yyyy";

  // Normalize Order · Requested → Order\nRequested (and one-time dd/MM → MM/dd when needed).
  nextItems = nextItems.map((it) => {
    const prevDesc = String(it?.description || "").trim();
    if (!isOrderDescription(prevDesc)) return it;
    let nextDesc = displayCrmOrderLineDescription(prevDesc);
    if (needsLegacyDateSwap) {
      nextDesc = swapDayMonthInRequestedDescription(nextDesc);
    }
    if (nextDesc === prevDesc) return it;
    const swappedDate =
      /(?:Requested|Dated)\s+(\d{2}\/\d{2}\/\d{4})/i.exec(nextDesc)?.[1] || "";
    changed = true;
    return {
      ...it,
      description: nextDesc,
      ...(swappedDate ? { requestedDate: swappedDate } : {}),
    };
  });
  if (changed) {
    orderCount = nextItems.filter((it) => isOrderDescription(it?.description)).length;
  }

  const rebuild = async (orderId: string, linesForOrder: any[]) => {
    const requestData = await loadShipmentRequest(clientUserId, orderId);
    let requestedDate = requestData
      ? formatShipDate(requestData.requestedAt ?? requestData.date ?? requestData.createdAt)
      : "";
    if (!requestedDate) {
      const prevDesc = String(
        linesForOrder.find((it) => isOrderDescription(it?.description))?.description || ""
      ).trim();
      const swapped = swapDayMonthInRequestedDescription(prevDesc);
      const match = /(?:Requested|Dated)\s+(\d{2}\/\d{2}\/\d{4})/i.exec(swapped);
      if (match?.[1] && swapped !== prevDesc) requestedDate = match[1];
    }
    const shipDate =
      linesForOrder.map((it) => String(it?.shipDate || "").trim()).find(Boolean) || "";
    const authoritative = computeRequestGrandTotal(requestData);
    const totalForOrder =
      authoritative > 0
        ? authoritative
        : money(linesForOrder.reduce((sum, it) => sum + money(it?.amount), 0));
    const existingId =
      linesForOrder.find(
        (it) => String(it?.sourceKey || "").trim() === orderLineSourceKey(orderId)
      )?.id ||
      linesForOrder.find((it) => isOrderDescription(it?.description))?.id ||
      newLineId();
    const orderUrl = clientUserId
      ? buildPrepcorexOrderOpenUrl(clientUserId, orderId)
      : "";
    return {
      id: existingId,
      description: formatOrderDescription(orderId, requestedDate),
      quantity: 1,
      unitPrice: totalForOrder,
      compareUnitPrice: 0,
      amount: totalForOrder,
      orderNumber: orderId,
      packaging: "Outbound",
      sourceKey: orderLineSourceKey(orderId),
      ...(orderUrl ? { orderUrl } : {}),
      ...(shipDate ? { shipDate } : {}),
      ...(requestedDate ? { requestedDate } : {}),
    };
  };

  for (const orderId of orderIds) {
    if (!orderId) continue;
    const legacy = nextItems.filter((it) =>
      isLegacyDetailKey(String(it?.sourceKey || ""), orderId)
    );
    const orderKey = orderLineSourceKey(orderId);
    const existingOrderLines = nextItems.filter(
      (it) =>
        String(it?.sourceKey || "").trim() === orderKey ||
        (String(it?.orderNumber || "").trim() === orderId &&
          isOrderDescription(it?.description))
    );

    if (legacy.length === 0) {
      if (existingOrderLines.length >= 1) {
        const prev = existingOrderLines[0];
        const refreshed = await rebuild(orderId, existingOrderLines);
        nextItems = [
          ...nextItems.filter(
            (it) =>
              String(it?.sourceKey || "").trim() !== orderKey &&
              !(
                String(it?.orderNumber || "").trim() === orderId &&
                isOrderDescription(it?.description)
              )
          ),
          refreshed,
        ];
        if (
          String(prev?.description || "") !== refreshed.description ||
          String(prev?.requestedDate || "") !== String(refreshed.requestedDate || "") ||
          money(prev?.amount) !== refreshed.amount ||
          existingOrderLines.length > 1
        ) {
          changed = true;
          orderCount += 1;
        }
      }
      continue;
    }

    const collapsed = await rebuild(orderId, [...legacy, ...existingOrderLines]);
    nextItems = [
      ...nextItems.filter(
        (it) =>
          !isLegacyDetailKey(String(it?.sourceKey || ""), orderId) &&
          String(it?.sourceKey || "").trim() !== orderKey &&
          !(
            String(it?.orderNumber || "").trim() === orderId &&
            isOrderDescription(it?.description)
          )
      ),
      collapsed,
    ];
    changed = true;
    orderCount += 1;
  }

  if (!changed && orderIds.size === 1) {
    const orderId = [...orderIds][0];
    const hasBreakdown = nextItems.some((it) => !isOrderDescription(it?.description));
    const hasOrderLine = nextItems.some((it) => isOrderDescription(it?.description));
    if (hasBreakdown && (!hasOrderLine || nextItems.length > 1)) {
      nextItems = [await rebuild(orderId, nextItems)];
      changed = true;
      orderCount = 1;
    }
  }

  const shippedIds = Array.isArray(data.prepcorexShippedIds)
    ? (data.prepcorexShippedIds as unknown[]).map((id) => String(id || "").trim()).filter(Boolean)
    : [];

  if (!changed) {
    if (needsLegacyDateSwap) {
      try {
        await updateDoc(ref, {
          lastPrepcorexOrderLineDateFormat: "MM/dd/yyyy",
          updatedAt: serverTimestamp(),
        });
      } catch {
        /* ignore */
      }
    }
    if (clientUserId && orderIds.size > 0) {
      try {
        await relinkPrepcorexOutboundDocs({
          clientUserId,
          invoiceId,
          orderIds: [...orderIds],
          shippedIds,
        });
      } catch (linkErr) {
        console.warn("[crm-invoice] could not re-link PrepCorex docs", linkErr);
      }
    }
    return { repaired: false, orderCount: 0 };
  }

  const subtotal = money(nextItems.reduce((sum, it) => sum + money(it?.amount), 0));
  const salesTax = money(data.salesTax);
  const shippingCost = money(data.shippingCost);
  const lateFee = money(data.lateFee);
  const amountPaid = money(data.amountPaid);
  const total = money(subtotal + salesTax + shippingCost);

  await updateDoc(ref, {
    items: nextItems,
    subtotal,
    total,
    outstandingBalance: money(total + lateFee - amountPaid),
    updatedAt: serverTimestamp(),
    lastPrepcorexOrderLineRepairAt: serverTimestamp(),
    lastPrepcorexOrderLineDateFormat: "MM/dd/yyyy",
  });

  if (clientUserId && orderIds.size > 0) {
    try {
      await relinkPrepcorexOutboundDocs({
        clientUserId,
        invoiceId,
        orderIds: [...orderIds],
        shippedIds,
      });
    } catch (linkErr) {
      console.warn("[crm-invoice] could not re-link PrepCorex docs after repair", linkErr);
    }
  }

  return { repaired: true, orderCount };
}
