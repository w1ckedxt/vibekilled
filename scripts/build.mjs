import { build } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';

await mkdir('dist', { recursive: true });
await cp('site/static', 'dist', {recursive:true});
await build({
  entryPoints: ['site/app.ts','site/admin.ts'],
  outdir: 'dist', external: ['/fonts/*'], bundle: true, minify: true,
  platform: 'browser', format: 'esm', target: ['es2022','safari16'],
});
