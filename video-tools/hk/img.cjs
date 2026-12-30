// AI stills for the Hinterkaifeck parts, from Pollinations (model zimage, 1080x1920).
//   node hk/img.cjs [name,name,...|all] [seed]   -> hk/web/img/<name>.jpg   (skips existing unless named)
// Key: Kiro secret "pollinations.ai" (env var of that name) or POLLINATIONS_API_KEY.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = __dirname, OUT = path.join(ROOT, 'web', 'img');
fs.mkdirSync(OUT, { recursive: true });
const KEY = process.env['pollinations.ai'] || process.env.POLLINATIONS_API_KEY;
if (!KEY) { console.error('no Pollinations key in env'); process.exit(1); }
const P = JSON.parse(fs.readFileSync(path.join(ROOT, 'img_prompts.json'), 'utf8'));
const SEEDS = P.seeds || {};
const arg = process.argv[2] || 'all';
const names = arg === 'all' ? Object.keys(P.shots).filter((n) => !fs.existsSync(path.join(OUT, n + '.jpg'))) : arg.split(',');
const fill = (s) => s.replace('{style}', P.style).replace(/\{farm\}/g, P.farm);

async function one(name) {
  const prompt = fill(P.shots[name]);
  const seed = process.argv[3] || SEEDS[name] || 1922;
  const url = `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?model=zimage&width=1080&height=1920&seed=${seed}&nologo=true&enhance=false`;
  for (let tries = 0; tries < 4; tries++) {
    const t0 = Date.now();
    try {
      const r = await fetch(url, { headers: { Authorization: 'Bearer ' + KEY } });
      const b = Buffer.from(await r.arrayBuffer());
      if (!r.ok || b.length < 20000) throw new Error(`${r.status} ${b.toString().slice(0, 200)}`);
      fs.writeFileSync(path.join(OUT, name + '.jpg'), b);
      console.log(`${name} ok ${(b.length / 1024).toFixed(0)} KB ${((Date.now() - t0) / 1000).toFixed(1)}s seed ${seed}`);
      return;
    } catch (e) { console.log(`${name} retry ${tries}: ${e.message}`); await new Promise((r) => setTimeout(r, 3000)); }
  }
  console.log(`${name} FAILED`);
}
(async () => {
  const q = [...names];
  await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) await one(q.shift()); }));
})();
