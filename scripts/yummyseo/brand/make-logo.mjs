// Renders YummySEO's sunburst logo at every size the app ships.
// Usage: node scripts/yummyseo/brand/make-logo.mjs <repo root> <output folder>
// then copy the PNGs and favicon.ico from the output folder into src/public/.
import { createRequire } from "node:module";
import { writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const repo = process.argv[2];
const out = process.argv[3];
const pnpmDir = join(repo, "node_modules/.pnpm");
const sharpDir = readdirSync(pnpmDir).find((d) => d.startsWith("sharp@"));
const sharp = createRequire(
  join(pnpmDir, sharpDir, "node_modules/sharp/package.json"),
)("sharp");

const C = "#FFF4EA";
const angles = [
  0, 32.7, 65.5, 98.2, 130.9, 163.6, 196.4, 229.1, 261.8, 294.5, 327.3,
];
function rays(r0, r1, w) {
  return angles
    .map((a) => {
      const t = (a * Math.PI) / 180;
      const x0 = 50 + r0 * Math.sin(t),
        y0 = 50 - r0 * Math.cos(t);
      const x1 = 50 + r1 * Math.sin(t),
        y1 = 50 - r1 * Math.cos(t);
      return `<path d="M${x0.toFixed(2)} ${y0.toFixed(2)}L${x1.toFixed(2)} ${y1.toFixed(2)}" stroke="${C}" stroke-width="${w}" stroke-linecap="round"/>`;
    })
    .join("");
}
const grad = `<defs><linearGradient id="g" x1="0" y1="2" x2="0" y2="98" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#E2669C"/><stop offset=".55" stop-color="#F09AA0"/><stop offset="1" stop-color="#F7C878"/></linearGradient></defs>`;
// Full mark, as on yummyseo.com: gradient disc, cream ring, 11 cream rays.
const full = (bg = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${grad}${bg}<circle cx="50" cy="50" r="48" fill="url(#g)"/><circle cx="50" cy="50" r="43" fill="${C}"/><circle cx="50" cy="50" r="40" fill="url(#g)"/>${rays(6, 40, 3.2)}</svg>`;
// Small mark for 16 and 32 px: no ring, thicker and shorter rays, so they survive.
const small = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${grad}<circle cx="50" cy="50" r="49" fill="url(#g)"/>${rays(12, 38, 7.5)}</svg>`;
// Home-screen icon: the full mark on a cream square (iOS fills transparency with black).
const touch = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-12 -12 124 124"><rect x="-12" y="-12" width="124" height="124" fill="${C}"/>${full().replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg>`;

writeFileSync(join(out, "logo.svg"), full());
writeFileSync(join(out, "logo-small.svg"), small);
const png = (svg, size, file) =>
  sharp(Buffer.from(svg), { density: 72 * (size / 100) * 4 })
    .resize(size, size)
    .png()
    .toFile(join(out, file));
await png(full(), 1024, "transparent-logo.png");
await png(full(), 512, "android-chrome-512x512.png");
await png(full(), 192, "android-chrome-192x192.png");
await png(touch, 180, "apple-touch-icon.png");
await png(small, 32, "favicon-32x32.png");
await png(small, 32, "favicon.png");
await png(small, 16, "favicon-16x16.png");
// favicon.ico: one 32x32 PNG inside an ICO container.
const p32 = await sharp(Buffer.from(small), { density: 1200 })
  .resize(32, 32)
  .png()
  .toBuffer();
const head = Buffer.alloc(22);
head.writeUInt16LE(0, 0);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(1, 4);
head.writeUInt8(32, 6);
head.writeUInt8(32, 7);
head.writeUInt8(0, 8);
head.writeUInt8(0, 9);
head.writeUInt16LE(1, 10);
head.writeUInt16LE(32, 12);
head.writeUInt32LE(p32.length, 14);
head.writeUInt32LE(22, 18);
writeFileSync(join(out, "favicon.ico"), Buffer.concat([head, p32]));
// A contact sheet to check the small sizes by eye, 8x enlarged without smoothing.
const sheet = await Promise.all(
  [
    [full(), 16],
    [small, 16],
    [full(), 32],
    [small, 32],
  ].map(async ([s, n]) =>
    sharp(
      await sharp(Buffer.from(s), { density: 1200 })
        .resize(n, n)
        .png()
        .toBuffer(),
    )
      .resize(n * 8, n * 8, { kernel: "nearest" })
      .png()
      .toBuffer(),
  ),
);
const W = 16 * 8 * 2 + 32 * 8 * 2 + 50;
await sharp({
  create: { width: W, height: 32 * 8, channels: 4, background: "#1b1d1c" },
})
  .composite([
    { input: sheet[0], left: 0, top: 0 },
    { input: sheet[1], left: 138, top: 0 },
    { input: sheet[2], left: 276, top: 0 },
    { input: sheet[3], left: 542, top: 0 },
  ])
  .png()
  .toFile(join(out, "contact-sheet.png"));
console.log("done");
