import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const UA = 'Route66Motel-AssetBuilder/1.0';

const TEXTURES = [
  'concrete_wall_008',
  'peeling_painted_wall',
  'corrugated_iron',
  'rusty_metal_02',
];

const SKIES = [
  'belfast_sunset_puresky',
];

const MODELS = [
  'modular_chainlink_fence',
  'old_tyre',
  'fire_hydrant',
  'propane_tank',
  'water_manhole_cover',
  'security_light',
  'dead_tree_trunk',
  'metal_office_desk',
  'drawer_cabinet',
];

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function downloadFile(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 256) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
}

async function fetchTextures() {
  for (const slug of TEXTURES) {
    try {
      const manifest = await fetchJson(`https://api.polyhaven.com/files/${slug}`);
      const outDir = path.join(ROOT, 'public', 'textures', 'ph', slug);
      const mapSpec = [
        ['Diffuse', 'diff.jpg'],
        ['nor_gl', 'nor.jpg'],
        ['Rough', 'rough.jpg'],
        ['AO', 'ao.jpg'],
      ];
      for (const [key, fname] of mapSpec) {
        const entry = manifest[key]?.['1k']?.jpg;
        if (!entry?.url) {
          console.log(`  [tex] ${slug} missing ${key} 1k jpg`);
          continue;
        }
        await downloadFile(entry.url, path.join(outDir, fname));
      }
      console.log(`[tex OK] ${slug}`);
    } catch (err) {
      console.warn(`[tex SKIP] ${slug}:`, err.message);
    }
  }
}

async function fetchSkies() {
  const outDir = path.join(ROOT, 'public', 'textures', 'ph', 'skies');
  for (const slug of SKIES) {
    const manifest = await fetchJson(`https://api.polyhaven.com/files/${slug}`);
    const url = manifest.hdri?.['2k']?.hdr?.url;
    if (!url) throw new Error(`Missing 2k HDR for ${slug}`);
    await downloadFile(url, path.join(outDir, `${slug}_2k.hdr`));
    console.log(`[sky OK] ${slug}_2k.hdr`);
  }
}

async function fetchModels() {
  for (const slug of MODELS) {
    try {
      const manifest = await fetchJson(`https://api.polyhaven.com/files/${slug}`);
      const gltfInfo = manifest.gltf?.['1k']?.gltf;
      if (!gltfInfo?.url) {
        console.warn(`[model SKIP] ${slug}: missing 1k gltf`);
        continue;
      }
      const outDir = path.join(ROOT, 'public', 'models', 'ph', slug);
      await downloadFile(gltfInfo.url, path.join(outDir, `${slug}.gltf`));
      const includes = gltfInfo.include || {};
      for (const [relPath, info] of Object.entries(includes)) {
        await downloadFile(info.url, path.join(outDir, relPath));
      }
      console.log(`[model OK] ${slug} (${Object.keys(includes).length + 1} files)`);
    } catch (err) {
      console.warn(`[model SKIP] ${slug}:`, err.message);
    }
  }
}

(async () => {
  await fetchTextures();
  await fetchSkies();
  await fetchModels();
  console.log('ROUTE 66 OVERHAUL POLY HAVEN ASSETS COMPLETE.');
})().catch((err) => {
  console.error('FETCH FAILED:', err);
  process.exit(1);
});
