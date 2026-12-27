import { cp, mkdir, rm, stat } from 'node:fs/promises';

const packageDir = new URL('dist/package/', import.meta.url);
await rm(packageDir, { recursive: true, force: true });
await mkdir(packageDir, { recursive: true });
await cp(new URL('dist/addon.js', import.meta.url), new URL('dist/package/addon.js', import.meta.url));
await cp(new URL('manifest.json', import.meta.url), new URL('dist/package/manifest.json', import.meta.url));
await stat(new URL('dist/package/addon.js', import.meta.url));
console.log('Bundle inputs ready in dist/package');
