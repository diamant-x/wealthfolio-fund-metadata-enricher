import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';

const rawManifest = readFileSync('manifest.json');
if (
  rawManifest.length >= 3 &&
  rawManifest[0] === 0xef &&
  rawManifest[1] === 0xbb &&
  rawManifest[2] === 0xbf
) {
  throw new Error('manifest.json must not have a UTF-8 BOM');
}

const manifest = JSON.parse(
  new TextDecoder('utf-8', { fatal: true }).decode(rawManifest),
);
const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));

if (manifest.main !== 'addon.js') {
  throw new Error('manifest.json "main" must be "addon.js"');
}
if (manifest.version !== packageJson.version) {
  throw new Error('manifest.json and package.json versions must match');
}
if (!existsSync('dist/addon.js')) {
  throw new Error('dist/addon.js is missing; run npm run build first');
}

const addonSource = readFileSync('dist/addon.js', 'utf8');
if (addonSource.includes('process.env') || addonSource.includes('process is not defined')) {
  throw new Error(
    'dist/addon.js contains process references; React and host dependencies must be externalized',
  );
}

writeFileSync(
  'dist/manifest.json',
  `${JSON.stringify(manifest, null, 2)}\n`,
);
copyFileSync('README.md', 'dist/README.md');
rmSync('wealthfolio-fund-metadata-enricher.zip', { force: true });

if (process.platform === 'win32') {
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      'Compress-Archive -Path dist\\manifest.json,dist\\addon.js,dist\\README.md -DestinationPath wealthfolio-fund-metadata-enricher.zip -Force',
    ],
    { stdio: 'inherit' },
  );
} else {
  execFileSync(
    'zip',
    ['-j', '-q', '-FS', 'wealthfolio-fund-metadata-enricher.zip',
      'dist/manifest.json', 'dist/addon.js', 'dist/README.md'],
    { stdio: 'inherit' },
  );
}

console.log('Created wealthfolio-fund-metadata-enricher.zip');
