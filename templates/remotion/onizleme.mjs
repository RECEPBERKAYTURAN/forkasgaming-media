// node onizleme.mjs <KompozisyonID> <klasor> <sn,sn,...>   seçilen anları JPEG kare olarak verir
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
const [id, klasor, anlar] = process.argv.slice(2);
const browserExecutable = process.env.CHROME ?? "/usr/bin/google-chrome";
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.tsx") });
const puppeteerInstance = await openBrowser("chrome", { browserExecutable });
const composition = await selectComposition({ serveUrl, id, browserExecutable, puppeteerInstance });
for (const [i, s] of anlar.split(",").entries())
  await renderStill({ serveUrl, composition, frame: Math.round(+s * composition.fps), imageFormat: "jpeg", jpegQuality: 90, browserExecutable, puppeteerInstance, output: path.join(klasor, `${String(i).padStart(2, "0")}.jpg`) });
await puppeteerInstance.close({ silent: true });
