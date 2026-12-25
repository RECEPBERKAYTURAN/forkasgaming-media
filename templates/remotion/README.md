# Forkas Remotion şablonları
Maç görüntüsü, oyuncu fotoğrafı, takım/turnuva/oyun logosu ve oyunun radar görseli kullanılmaz. Harita kendi çizimimizdir, ekranda "temsili canlandırma" yazar.

## Kurulum
`npm ci` (Remotion'ın kendi Chrome'u inmez, hazır `/usr/bin/google-chrome` kullanılır; başka yol için `CHROME=...`).

## Şablon 1: "1 VS X" (`src/BirVsX.tsx`)
Yeni video için kod değişmez: `veri/woxic-1v4.json` kopyalanır, içindeki bilgiler değiştirilir, `src/index.tsx` listesine eklenir.
- Zamanlar saniye ya da `[satır, oran]` olarak yazılır. Ses gelince yalnızca `satirlar` içindeki `bas`/`son` (istenirse `kelimeler`), `bitis` ve `ses` (public/ içindeki dosya) güncellenir; harita olayları kendiliğinden uyar.
- `yazi` büyük harfle elle yazılır (woxic → WOXIC); `|` altyazı öbeğini ayırır.
- Her video iki kompozisyondur: `<id>-ig` (Instagram) ve `<id>-tt` (TikTok, yazılar iki yandan %15 içeride). İkisi de ortalıdır.

Önizleme: `node onizleme.mjs woxic-1v4-ig out 0,2.6,5.7,8.3,9.6,11.3,13.4,16`
Render: `npx remotion render src/index.tsx woxic-1v4-ig out/ig.mp4 --browser-executable=/usr/bin/google-chrome --concurrency=2`
