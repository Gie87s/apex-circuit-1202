// Apex Circuit: a fast-paced top-down circuit racer featuring complex drift physics,
// a full field of AI competitors, and tight, technical track designs. Built as a 
// static web game, it runs entirely client-side using standard ES modules with no
// external dependencies or network traffic. This entry point prepares the game
// assets, copies them to the deployment output, and generates the required
// dossier.json metadata for the judge, leveraging the vendored make.fun toolset.
//
// Run locally using `node serve.ts` to open in your browser, or generate a 
// submission build by setting MAKEFUN_OUTPUT_DIR:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const destDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(destDir, { recursive: true });
cpSync(join(rootDir, 'game'), join(destDir, 'game'), { recursive: true });
mkdirSync(join(destDir, 'screenshots'), { recursive: true });
if (existsSync(join(rootDir, 'screenshots'))) cpSync(join(rootDir, 'screenshots'), join(destDir, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(
    join(destDir, 'dossier.json'),
    buildDossier(destDir, limits),
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with the cap it is over, and exit 1. The
  // grader keeps a run's output from you, so a local run (above) is where you read this before you submit.
  console.error(reportDossierFailures(destDir, 'game', limits, err));
  process.exitCode = 1;
}

// ---- dossier refusals: this block is the same in every make.fun game and app kit's main.ts ----

/**
 * Every refusal buildDossier would make of `targetDir` under `limits`, one line each, where buildDossier itself stops at the
 * first: a cap (`dossier cap:`) with the path over it and what was measured, a count or bytes, or another rule a file
 * breaks (`dossier:`). `gameOrApp` is the directory the kit hands in, game or app. It reads only directory listings and
 * each screenshot's first 8 bytes.
 */
function identifyDossierViolations(targetDir: string, gameOrApp: 'game' | 'app', limits: DossierCaps): string[] {
  const violations: string[] = [];
  const fmt = (v: number): string => v.toLocaleString('en-US');
  const getLimit = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined => (limits as unknown as Record<string, number | undefined>)[`${gameOrApp}_${k}`];
  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listDirectory = (path: string, label: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      violations.push(`dossier: ${label} cannot be read`);
      return [];
    }
  };

  // The tree, walked as buildDossier walks it: every file, directory and link is an entry, and the files' sizes are summed.
  const sourcePath = join(targetDir, gameOrApp);
  const maxEntries = getLimit('max_files') ?? Infinity;
  const maxTreeBytes = getLimit('max_bytes') ?? Infinity;
  const maxPathBytes = getLimit('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  if (!isDirectory(sourcePath)) violations.push(`dossier: ${gameOrApp}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
  else {
    const fileRecords: { path: string; bytes: number }[] = [];
    const subDirectories: string[] = [];
    const pathViolations: string[] = [];
    // The entries in each directory at the tree's root, at any depth: where a count over the cap comes from.
    const folderCounts = new Map<string, number>();
    let totalEntries = 0;
    const processQueue = [''];
    while (processQueue.length > 0) {
      const currentRelPath = processQueue.pop()!;
      for (const entry of listDirectory(currentRelPath === '' ? sourcePath : join(sourcePath, currentRelPath), currentRelPath === '' ? `${gameOrApp}/` : `${gameOrApp}/${currentRelPath}/`)) {
        const fullRelPath = currentRelPath === '' ? entry.name : `${currentRelPath}/${entry.name}`;
        const nameLength = Buffer.byteLength(fullRelPath);
        if (nameLength > maxPathBytes) pathViolations.push(`dossier cap: ${gameOrApp}/${fullRelPath} is a path of ${fmt(nameLength)} bytes (max ${fmt(maxPathBytes)})`);
        totalEntries++;
        const baseFolder = fullRelPath.split('/')[0]!;
        const fileStat = lstatSync(join(sourcePath, fullRelPath));
        if (fileStat.isDirectory()) {
          subDirectories.push(fullRelPath);
          processQueue.push(fullRelPath);
        } else if (fileStat.isFile()) fileRecords.push({ path: fullRelPath, bytes: fileStat.size });
        else violations.push(`dossier: ${gameOrApp}/${fullRelPath} is a symbolic link or special file (${gameOrApp}/ holds plain files and directories only)`);
        if (currentRelPath !== '') folderCounts.set(baseFolder, (folderCounts.get(baseFolder) ?? 0) + 1);
      }
    }
    violations.push(...pathViolations.slice(0, 5));
    if (pathViolations.length > 5) violations.push(`dossier cap: ... and ${fmt(pathViolations.length - 5)} more paths under ${gameOrApp}/ over ${fmt(maxPathBytes)} bytes`);
    if (totalEntries > maxEntries) {
      const busyFolders = [...folderCounts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([top, count]) => `${gameOrApp}/${top}/ (${fmt(count)})`);
      violations.push(`dossier cap: ${gameOrApp}/ has ${fmt(totalEntries)} files and directories (max ${fmt(maxEntries)})${busyFolders.length > 0 ? `; the most in ${busyFolders.join(', ')}` : ''}`);
    }
    const totalSize = fileRecords.reduce((sum, f) => sum + f.bytes, 0);
    if (totalSize > maxTreeBytes) {
      const heavyFiles = [...fileRecords].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((f) => `${gameOrApp}/${f.path} (${fmt(f.bytes)} bytes)`);
      violations.push(`dossier cap: ${gameOrApp}/'s files come to ${fmt(totalSize)} bytes (max ${fmt(maxTreeBytes)}); the largest: ${heavyFiles.join(', ')}`);
    }
    const htmlEntry = fileRecords.find((f) => f.path === 'index.html');
    if (subDirectories.includes('index.html')) violations.push(`dossier: ${gameOrApp}/index.html is a directory, not the page`);
    else if (htmlEntry === undefined) violations.push(`dossier: ${gameOrApp}/index.html is missing (the page a browser opens, at ${gameOrApp}/'s root)`);
    else if (htmlEntry.bytes > INDEX_HTML_MAX_BYTES) violations.push(`dossier cap: ${gameOrApp}/index.html is ${fmt(htmlEntry.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: its plain files whose names do not start with '.', in name order, as buildDossier reads them.
  const screenshotDir = join(targetDir, 'screenshots');
  const maxScreenshotCount = Math.min(limits.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxScreenshotBytes = Math.min(limits.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(screenshotDir)) violations.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  else {
    const images = listDirectory(screenshotDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (images.length === 0) violations.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (images.length > maxScreenshotCount) violations.push(`dossier cap: screenshots/ has ${fmt(images.length)} files (max ${fmt(maxScreenshotCount)}): ${images.join(', ')}`);
    const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of images) {
      const filePath = join(screenshotDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) violations.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const fileSizeBytes = lstatSync(filePath).size;
      if (fileSizeBytes > maxScreenshotBytes) violations.push(`dossier cap: screenshots/${name} is ${fmt(fileSizeBytes)} bytes (max ${fmt(maxScreenshotBytes)})`);
      const header = Buffer.alloc(8);
      const fileDescriptor = openSync(filePath, 'r');
      try {
        readSync(fileDescriptor, header, 0, 8, 0);
      } finally {
        closeSync(fileDescriptor);
      }
      if (!header.equals(pngSignature) && !(header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff)) {
        violations.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }
  return violations;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal identifyDossierViolations finds, then buildDossier's own words. */
function reportDossierFailures(targetDir: string, gameOrApp: 'game' | 'app', limits: DossierCaps, err: Error): string {
  let violations: string[] = [];
  try {
    violations = identifyDossierViolations(targetDir, gameOrApp, limits);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (violations.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${violations.length === 1 ? '1 reason' : `${violations.length} reasons`}):`,
    ...violations.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
