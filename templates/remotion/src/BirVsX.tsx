import React from "react";
import { AbsoluteFill, Audio, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { obekler, sn, T, Satir } from "./zaman";

type Nokta = [T, number, number];
export type Veri = {
  id: string; etiket: string; kanca: [string, string][]; kancaSoru: string; kancaSure: number;
  oyuncu: string; rakipSayisi: number; can?: { deger: number; t: T }; satirlar: Satir[]; bitis: number; ses?: string;
  harita: { odalar: number[][]; kutular: number[][]; bolgeler: { ad: string; x: number; y: number; w: number; h: number }[]; yazilar: [string, number, number][] };
  kamera: { t: T; x: number; y: number; s: number }[];
  yol: Nokta[];
  bomba?: { x: number; y: number; basla: T; bitir: T };
  rakipler: { ad: string; yol: Nokta[]; vurulma: T; rozet?: string }[];
  sonuc: { ust: string; alt: string[]; soru: string[]; dugme: string };
};
export type Props = { veri: Veri; surum: "ig" | "tt" };

const R = { yesil: "#2CF08B", kirmizi: "#FF3B4E", sari: "#FFD23F", beyaz: "#FFFFFF", zemin: "#0A1016" } as const;
const ANTON = "Anton, sans-serif";
const INTER = "Inter, sans-serif";
const sabit = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const golge = "0 6px 26px rgba(0,0,0,.75)";

const seri = (t: number, ts: number[], vs: number[], easing = Easing.inOut(Easing.quad)) =>
  ts.length === 1 ? vs[0] : interpolate(t, ts, vs, { ...sabit, easing });

export const BirVsX: React.FC<Props> = ({ veri: v, surum }) => {
  const kare = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = kare / fps;
  const z = (x: T) => sn(x, v.satirlar);
  // TikTok'ta yazılar iki yandan %15 içeride kalır, ikisi de tam ortalıdır.
  const en = surum === "tt" ? 756 : 980;
  const olcek = surum === "tt" ? 0.79 : 1;
  const yay = (bas: number, damping = 13) => spring({ frame: kare - bas * fps, fps, config: { damping, stiffness: 190, mass: 0.6 } });
  const konum = (yol: Nokta[], an: number) => {
    const ts = yol.map((n) => z(n[0]));
    return { x: seri(an, ts, yol.map((n) => n[1])), y: seri(an, ts, yol.map((n) => n[2])) };
  };

  const vurulmalar = v.rakipler.map((r) => z(r.vurulma));
  const olen = vurulmalar.filter((k) => t >= k).length;
  const sonVurulma = Math.max(-9, ...vurulmalar.filter((k) => t >= k));
  const sonucBas = v.satirlar[v.satirlar.length - 1].bas - 0.15;
  const sonuc = t >= sonucBas;
  const kanca = t < v.kancaSure;

  const kt = v.kamera.map((k) => z(k.t));
  const yumusak = Easing.inOut(Easing.cubic);
  const kx = seri(t, kt, v.kamera.map((k) => k.x), yumusak);
  const ky = seri(t, kt, v.kamera.map((k) => k.y), yumusak);
  const ks = seri(t, kt, v.kamera.map((k) => k.s), yumusak);
  const sars = Math.max(0, 1 - (t - sonVurulma) / 0.28) * 9;
  const ox = Math.sin(kare * 2.3) * sars;
  const oy = Math.cos(kare * 3.1) * sars;

  const ben = konum(v.yol, t);
  const siradaki = v.rakipler.findIndex((_, i) => t < vurulmalar[i]);
  const hedefNo = t - sonVurulma < 0.35 ? vurulmalar.indexOf(sonVurulma) : siradaki;
  const hedef = hedefNo >= 0 ? konum(v.rakipler[hedefNo].yol, Math.min(t, vurulmalar[hedefNo])) : ben;
  const aci = (Math.atan2(hedef.y - ben.y, hedef.x - ben.x) * 180) / Math.PI;
  const nabiz = 0.5 + 0.5 * Math.sin(t * 7);

  const kurulum = v.bomba ? interpolate(t, [z(v.bomba.basla), z(v.bomba.bitir)], [0, 1], sabit) : 0;
  const canVar = v.can && t >= z(v.can.t);
  const obek = v.satirlar.slice(0, -1).flatMap(obekler).filter((o) => t >= o.bas).pop();

  return (
    <AbsoluteFill style={{ background: R.zemin, overflow: "hidden" }}>
      {v.ses ? <Audio src={staticFile(v.ses)} /> : null}
      <style>{`@font-face{font-family:Anton;src:url(${staticFile("Anton-Regular.ttf")})}@font-face{font-family:Inter;font-weight:100 900;src:url(${staticFile("Inter.ttf")})}`}</style>

      {/* HARİTA: tamamı kendi çizimimiz, oyunun radar görseli kullanılmaz */}
      <svg width={1080} height={1920} style={{ position: "absolute", filter: kanca || sonuc ? "blur(7px) brightness(.42)" : undefined }}>
        <defs>
          <pattern id="izgara" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#17242F" strokeWidth="1.2" /></pattern>
          <pattern id="tarama" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="14" fill={R.sari} opacity=".2" /></pattern>
          <radialGradient id="koni" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="170"><stop offset="0" stopColor={R.yesil} stopOpacity=".5" /><stop offset="1" stopColor={R.yesil} stopOpacity="0" /></radialGradient>
        </defs>
        <g transform={`translate(${540 + ox} ${870 + oy}) scale(${ks}) translate(${-kx} ${-ky})`}>
          <rect x={-1500} y={-1500} width={4000} height={4000} fill="url(#izgara)" />
          {v.harita.odalar.map(([x, y, w, h], i) => <rect key={i} x={x + 9} y={y + 13} width={w} height={h} rx={8} fill="#04070A" stroke="#04070A" strokeWidth={14} />)}
          {v.harita.odalar.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} rx={8} fill="#6F93A8" stroke="#6F93A8" strokeWidth={9} />)}
          {v.harita.odalar.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} rx={5} fill="#22343F" />)}
          {v.harita.bolgeler.map((b) => (
            <g key={b.ad}>
              <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={6} fill="url(#tarama)" stroke={R.sari} strokeOpacity={0.7} strokeWidth={3} strokeDasharray="12 8" />
              <text x={b.x + 14} y={b.y + 58} fill={R.sari} fontFamily={ANTON} fontSize={54} opacity={0.85}>{b.ad}</text>
            </g>
          ))}
          {v.harita.kutular.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} rx={4} fill="#4A6271" stroke="#89A9BB" strokeWidth={2.5} />)}
          {v.harita.yazilar.map(([ad, x, y]) => <text key={ad} x={x} y={y + 8} textAnchor="middle" fill="#A9C3D1" fontFamily={INTER} fontWeight={800} fontSize={20} letterSpacing={2}>{ad}</text>)}

          {v.bomba && t >= z(v.bomba.basla) ? (
            <g transform={`translate(${v.bomba.x} ${v.bomba.y})`}>
              {kurulum < 1
                ? <circle r={38} fill="none" stroke={R.sari} strokeWidth={6} strokeDasharray={`${kurulum * 239} 239`} transform="rotate(-90)" />
                : <circle r={26 + ((t * 46) % 46)} fill="none" stroke={R.kirmizi} strokeWidth={3} opacity={1 - ((t * 46) % 46) / 46} />}
              <g>
                <rect x={-20} y={-14} width={40} height={28} rx={5} fill="#241512" stroke={R.sari} strokeWidth={3} />
                <rect x={-13} y={-8} width={18} height={10} rx={2} fill={kurulum < 1 ? "#5C4A20" : nabiz > 0.5 ? R.kirmizi : "#5A1720"} />
                <circle cx={12} cy={-3} r={3.5} fill={R.sari} />
                <path d="M-10 -14 q4 -12 14 -8" fill="none" stroke={R.sari} strokeWidth={3} />
              </g>
            </g>
          ) : null}

          {v.rakipler.map((r, i) => {
            const vt = vurulmalar[i];
            const p = konum(r.yol, Math.min(t, vt));
            const d = t - vt;
            if (d >= 0) {
              const o = interpolate(d, [0, 0.5], [1, 0.45], sabit);
              return (
                <g key={r.ad}>
                  {d < 0.22 ? <line x1={ben.x} y1={ben.y} x2={p.x} y2={p.y} stroke="#FFF6C9" strokeWidth={7 * (1 - d / 0.22)} strokeLinecap="round" /> : null}
                  {d < 0.5 ? <circle cx={p.x} cy={p.y} r={16 + d * 130} fill="none" stroke={R.kirmizi} strokeWidth={8 * (1 - d / 0.5)} /> : null}
                  <g transform={`translate(${p.x} ${p.y})`} opacity={o} stroke="#93A4AE" strokeWidth={7} strokeLinecap="round"><path d="M-12 -12L12 12M12 -12L-12 12" /></g>
                </g>
              );
            }
            return (
              <g key={r.ad} transform={`translate(${p.x} ${p.y})`}>
                <circle r={24 + nabiz * 6} fill={R.kirmizi} opacity={0.22} />
                <circle r={16} fill={R.kirmizi} stroke="#fff" strokeWidth={3.5} />
              </g>
            );
          })}

          <g transform={`translate(${ben.x} ${ben.y})`}>
            <path d="M0 0L161 -55A170 170 0 0 1 161 55Z" fill="url(#koni)" transform={`rotate(${aci})`} />
            <circle r={26 + nabiz * 6} fill={R.yesil} opacity={0.25} />
            <circle r={18} fill={R.yesil} stroke="#fff" strokeWidth={4} />
            <g transform="translate(0 44)">
              <rect x={-44} y={-14} width={88} height={30} rx={6} fill="#07130D" opacity={0.85} />
              <text y={9} textAnchor="middle" fill={R.yesil} fontFamily={INTER} fontWeight={900} fontSize={23}>{v.oyuncu}</text>
            </g>
          </g>
        </g>
      </svg>
      <AbsoluteFill style={{ background: "linear-gradient(180deg,rgba(6,10,14,.97) 0,rgba(6,10,14,.9) 23%,transparent 31%,transparent 57%,rgba(6,10,14,.86) 70%,rgba(6,10,14,.97) 100%)" }} />

      {/* SAYAÇ */}
      {!kanca && !sonuc ? (
        <div style={{ position: "absolute", top: 190, width: 1080, display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 30 * olcek, fontFamily: ANTON, fontSize: 190 * olcek, lineHeight: 1.05, textShadow: golge }}>
            <span style={{ color: R.yesil }}>1</span>
            <span style={{ color: "#fff", fontSize: 92 * olcek }}>VS</span>
            <span style={{ color: olen === v.rakipSayisi ? "#93A4AE" : R.kirmizi, minWidth: 100 * olcek, textAlign: "center", transform: `scale(${sonVurulma > 0 ? 1.3 - 0.3 * yay(sonVurulma) : 1})` }}>{v.rakipSayisi - olen}</span>
          </div>
          {canVar ? (
            <div style={{ display: "flex", alignItems: "center", gap: 16, transform: `scale(${yay(z(v.can!.t))})`, fontFamily: ANTON, fontSize: 44, color: "#fff" }}>
              <span>CAN</span>
              <div style={{ width: 300, height: 26, borderRadius: 13, background: "#2A343C", overflow: "hidden" }}><div style={{ width: `${v.can!.deger}%`, height: "100%", background: R.kirmizi, opacity: 0.65 + nabiz * 0.35 }} /></div>
              <span style={{ color: R.kirmizi }}>{v.can!.deger}</span>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* VURUŞ BİLDİRİMİ */}
      {!sonuc && sonVurulma > 0 && t - sonVurulma < 1.1 ? (() => {
        const r = v.rakipler[vurulmalar.indexOf(sonVurulma)];
        return (
          <div style={{ position: "absolute", top: 1090, width: 1080, display: "flex", justifyContent: "center", transform: `scale(${yay(sonVurulma)})` }}>
            <div style={{ display: "flex", gap: 18, alignItems: "center", background: "rgba(7,12,16,.92)", border: `3px solid ${R.yesil}`, borderRadius: 12, padding: "10px 26px", fontFamily: INTER, fontWeight: 900, fontSize: 38 }}>
              <span style={{ color: R.yesil }}>{v.oyuncu}</span>
              <svg width={40} height={40} viewBox="-20 -20 40 40" stroke="#fff" strokeWidth={4} fill="none"><circle r={12} /><path d="M0 -19V-6M0 19V6M-19 0H-6M19 0H6" /></svg>
              <span style={{ color: R.kirmizi, textDecoration: "line-through" }}>{r.ad}</span>
              {r.rozet ? <span style={{ background: R.sari, color: "#111", borderRadius: 6, padding: "2px 12px", fontSize: 32 }}>{r.rozet}</span> : null}
            </div>
          </div>
        );
      })() : null}

      {/* KELİME KELİME ALTYAZI */}
      {!kanca && !sonuc && obek ? (
        <div style={{ position: "absolute", top: 1200, height: 300, width: 1080, display: "flex", justifyContent: "center", alignItems: "center" }}>
          <div style={{ width: en, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: `${10 * olcek}px ${16 * olcek}px`, fontFamily: ANTON, fontSize: 108 * olcek, lineHeight: 1.18 }}>
            {obek.kelimeler.map((w, i) => {
              const etkin = t >= w.bas && (t < w.son || i === obek.kelimeler.length - 1);
              return <span key={i} style={{ padding: "12px 16px 2px", lineHeight: 1.12, borderRadius: 10, color: etkin ? "#08130D" : "#fff", background: etkin ? R.yesil : "transparent", opacity: t >= w.bas ? 1 : 0.5, textShadow: etkin ? "none" : golge, transform: `scale(${etkin ? 0.9 + 0.1 * yay(w.bas) : 1})` }}>{w.k}</span>;
            })}
          </div>
        </div>
      ) : null}
      {!kanca && !sonuc ? <div style={{ position: "absolute", top: 1512, width: 1080, textAlign: "center", fontFamily: INTER, fontWeight: 700, fontSize: 26, color: "#A9BAC4" }}>temsili canlandırma</div> : null}

      {/* KANCA: ilk karede hazır, solarak gelmez */}
      {kanca ? (
        <AbsoluteFill style={{ alignItems: "center", fontFamily: ANTON, textAlign: "center" }}>
          <div style={{ marginTop: 380, background: "#fff", color: "#0A1016", borderRadius: 8, padding: "6px 26px", fontSize: 50 * olcek }}>{v.etiket}</div>
          <div style={{ display: "flex", gap: 24, alignItems: "center", margin: "44px 0 26px" }}>
            <i style={{ width: 88, height: 88, borderRadius: 99, background: R.yesil, border: "7px solid #fff", boxShadow: `0 0 60px ${R.yesil}` }} />
            <span style={{ color: "#fff", fontSize: 60, margin: "0 12px" }}>VS</span>
            {v.rakipler.map((r, i) => <i key={r.ad} style={{ width: 70, height: 70, borderRadius: 99, background: R.kirmizi, border: "6px solid #fff", transform: `scale(${1 + 0.09 * Math.sin(t * 12 + i)})` }} />)}
          </div>
          {v.kanca.map(([y, renk]) => <div key={y} style={{ color: R[renk as keyof typeof R], fontSize: 172 * olcek, lineHeight: 1.2, textShadow: golge }}>{y}</div>)}
          <div style={{ marginTop: 34, background: R.sari, color: "#111", borderRadius: 10, padding: "0 44px", fontSize: 128 * olcek, lineHeight: 1.3, transform: `scale(${1 + 0.05 * Math.sin(t * 9)})` }}>{v.kancaSoru}</div>
        </AbsoluteFill>
      ) : null}

      {/* SONUÇ KARTI */}
      {sonuc ? (
        <AbsoluteFill style={{ alignItems: "center", fontFamily: ANTON, textAlign: "center" }}>
          <div style={{ marginTop: 270, width: 860 * olcek, background: "rgba(8,18,14,.94)", border: `6px solid ${R.yesil}`, borderRadius: 26, padding: "26px 0 34px", transform: `scale(${0.8 + 0.2 * yay(sonucBas)})`, boxShadow: `0 0 90px ${R.yesil}44` }}>
            <div style={{ color: "#fff", fontSize: 92 * olcek, lineHeight: 1.2 }}>{v.oyuncu}</div>
            <div style={{ fontSize: 210 * olcek, lineHeight: 1.15, color: "#fff" }}><span style={{ color: R.yesil }}>1</span><span style={{ fontSize: 100 * olcek, margin: "0 26px" }}>VS</span><span style={{ color: "#7B8B95", textDecoration: "line-through", textDecorationColor: R.kirmizi }}>{v.rakipSayisi}</span></div>
            <div style={{ display: "inline-block", background: R.yesil, color: "#08130D", borderRadius: 8, padding: "0 28px", fontSize: 80 * olcek, lineHeight: 1.3 }}>{v.sonuc.ust}</div>
            {v.sonuc.alt.map((a) => <div key={a} style={{ fontFamily: INTER, fontWeight: 800, fontSize: 36 * olcek, color: "#C9D6DD", marginTop: 14 }}>{a}</div>)}
          </div>
          <div style={{ marginTop: 40 }}>
            {v.sonuc.soru.map((s, i) => <div key={s} style={{ fontSize: 150 * olcek, lineHeight: 1.16, color: i ? R.sari : "#fff", textShadow: golge, transform: `scale(${yay(sonucBas + 0.2 + i * 0.2)})` }}>{s}</div>)}
          </div>
          <div style={{ marginTop: 28, background: R.kirmizi, color: "#fff", borderRadius: 12, padding: "0 46px", fontSize: 84 * olcek, lineHeight: 1.4, transform: `scale(${yay(sonucBas + 0.8) * (1 + 0.03 * nabiz)})` }}>{v.sonuc.dugme}</div>
        </AbsoluteFill>
      ) : null}

      <Img src={staticFile("logo_white.png")} style={{ position: "absolute", top: 66, left: 485, width: 110 }} />
    </AbsoluteFill>
  );
};
