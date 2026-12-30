export const B_CARD_STATS_COLLECTION = "bCardStats";
export const B_CARD_STATS_DOC = "public";

export type BCardScanStats = {
  totalOpens: number;
  todayOpens: number;
  todayKey: string;
  lastOpenAt: string | null;
};

export function bCardTodayKey(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function emptyBCardScanStats(): BCardScanStats {
  return {
    totalOpens: 0,
    todayOpens: 0,
    todayKey: bCardTodayKey(),
    lastOpenAt: null,
  };
}
