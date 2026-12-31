// Builds one self-contained index.html (three.js inlined) from template.html + main.js
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

mkdirSync('dist', { recursive: true });
await build({
  entryPoints: ['main.js'],
  bundle: true,
  format: 'iife',
  target: ['es2019'],
  minify: true,
  legalComments: 'none',
  outfile: 'dist/bundle.js',
  logLevel: 'info',
});
const bundle = readFileSync('dist/bundle.js', 'utf8');
const html = readFileSync('template.html', 'utf8');
const out = html.replace('<!--BUNDLE-->', '<script>\n' + bundle + '\n</script>');
writeFileSync('index.html', out);
writeFileSync('dist/index.html', out);
console.log('built index.html', (out.length / 1024).toFixed(0) + ' KB');
