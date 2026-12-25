// Zamanlar ya saniye (4.2) ya da [satır, oran] olarak yazılır: [1, 0.5] = 2. seslendirme satırının ortası.
// Böylece yeni ses gelince yalnızca "satirlar" içindeki bas/son değişir, animasyon kendiliğinden uyar.
export type T = number | [number, number];
export type Satir = { bas: number; son: number; yazi: string; kelimeler?: number[] };

export const sn = (t: T, satirlar: Satir[]) =>
  typeof t === "number" ? t : satirlar[t[0]].bas + (satirlar[t[0]].son - satirlar[t[0]].bas) * t[1];

export type Kelime = { k: string; bas: number; son: number };
export type Obek = { kelimeler: Kelime[]; bas: number; son: number };

const RAKAM: Record<string, number> = { "4": 1, "18": 3 };
const hece = (k: string) => {
  const r = k.replace(/[^0-9]/g, "");
  if (r) return RAKAM[r] ?? r.length * 2;
  return Math.max(1, (k.match(/[AEIİOÖUÜ]/g) ?? []).length);
};

// "|" altyazı öbeğini ayırır. "kelimeler" (başlangıç saniyeleri) yoksa süre hecelere göre dağıtılır.
export const obekler = (s: Satir): Obek[] => {
  const gruplar = s.yazi.split("|").map((g) => g.trim().split(/\s+/));
  const hepsi = gruplar.flat();
  const toplam = hepsi.reduce((a, k) => a + hece(k), 0);
  let gecen = 0;
  const baslar = hepsi.map((k, i) => {
    const b = s.kelimeler?.[i] ?? s.bas + ((s.son - s.bas) * gecen) / toplam;
    gecen += hece(k);
    return b;
  });
  let n = 0;
  return gruplar.map((g) => {
    const kelimeler = g.map((k) => {
      const w = { k, bas: baslar[n], son: baslar[n + 1] ?? s.son };
      n++;
      return w;
    });
    return { kelimeler, bas: kelimeler[0].bas, son: kelimeler[kelimeler.length - 1].son };
  });
};
