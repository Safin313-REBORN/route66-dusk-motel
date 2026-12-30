import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const UA = 'Route66Motel-AssetBuilder/1.0';

const MODELS = [
  'covered_car',
  'quiver_tree_02',
  'dead_quiver_trunk',
  'shrub_03',
  'shrub_04',
  'namaqualand_boulder_02',
  'rock_07',
  'rock_face_01',
  'Television_01',
  'Lantern_01',
  'WetFloorSign_01',
  'ArmChair_01',
  'Sofa_01',
  'CashRegister_01',
  'vintage_oil_lamp',
  'ClassicNightstand_01',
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
  await fetchModels();
  console.log('PHOTOSCANNED ASSETS COMPLETE.');
})().catch((err) => {
  console.error('FETCH FAILED:', err);
  process.exit(1);
});
