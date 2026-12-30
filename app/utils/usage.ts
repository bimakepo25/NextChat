// Penghitung pemakaian lokal per model per hari (di browser ini saja).
// Bukan sisa kuota resmi provider — hanya catatan berapa kali model dipakai hari ini.
const KEY_PREFIX = "nextchat-usage-";

function todayKey() {
  const d = new Date();
  return KEY_PREFIX + d.toISOString().slice(0, 10);
}

export function recordUsage(model: string, providerName?: string) {
  try {
    const key = todayKey();
    const raw = localStorage.getItem(key);
    const data: Record<string, number> = raw ? JSON.parse(raw) : {};
    const id = `${model}@${providerName ?? ""}`;
    data[id] = (data[id] ?? 0) + 1;
    localStorage.setItem(key, JSON.stringify(data));
  } catch {}
}

export function usageToday(model: string, providerName?: string): number {
  try {
    const raw = localStorage.getItem(todayKey());
    if (!raw) return 0;
    const data: Record<string, number> = JSON.parse(raw);
    return data[`${model}@${providerName ?? ""}`] ?? 0;
  } catch {
    return 0;
  }
}

// Perkiraan limit harian yang diketahui (bukan jaminan; provider bisa berubah).
export function dailyLimitHint(model: string): number | undefined {
  if (model === "gemini-4-hydrogen") return 20;
  if (model.endsWith(":free")) return 50;
  if (model === "gemini-3.5-flash-lite") return 500;
  return undefined;
}
