import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve('.');
const extDir = path.join(rootDir, 'extension');
const distDir = path.join(rootDir, 'dist');
const manifestPath = path.join(extDir, 'manifest.json');

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (!manifest.version || manifest.manifest_version !== 3) {
  throw new Error('Invalid extension/manifest.json: expected Manifest V3 with a version.');
}

// Verify every file referenced by manifest exists
const requiredFiles = [
  manifest.background?.service_worker,
  manifest.action?.default_popup,
  ...Object.values(manifest.icons || {}),
  ...Object.values(manifest.action?.default_icon || {}),
  'shared/site-registry.js',
  'shared/listing-utils.js',
  'content/content.js',
  'content/content.css'
].filter(Boolean);

for (const rel of requiredFiles) {
  const full = path.join(extDir, rel);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing required extension file: extension/${rel}`);
  }
}

fs.mkdirSync(distDir, { recursive: true });
const zipName = `ruleout-v${manifest.version}.zip`;
const outPath = path.join(distDir, zipName);
if (fs.existsSync(outPath)) {
  fs.unlinkSync(outPath);
}

// Prefer zip CLI, fall back to Python 3 stdlib zipfile (no npm dependencies needed)
let packaged = false;
try {
  execFileSync('zip', ['-r', '-X', outPath, '.', '-x', '*.DS_Store', '*__MACOSX*', '*.map'], {
    cwd: extDir,
    stdio: 'pipe'
  });
  packaged = true;
} catch {
  // Fallback to python3 zipfile
}

if (!packaged) {
  const pyScript = `
import os, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(src):
        dirs.sort()
        for f in sorted(files):
            if f == '.DS_Store' or f.endswith('.map'):
                continue
            full = os.path.join(root, f)
            arc = os.path.relpath(full, src)
            zf.write(full, arc)
`;
  execFileSync('python3', ['-c', pyScript, extDir, outPath], { stdio: 'inherit' });
}

const stat = fs.statSync(outPath);
const kb = (stat.size / 1024).toFixed(1);
console.log(`✓ Packaged ${zipName} (${kb} KB) -> ${outPath}`);
