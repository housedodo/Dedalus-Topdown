#!/usr/bin/env node
/* Bundles index.html + src/*.js into ONE self-contained HTML file (no doctype/html/head/body wrapper), which is the
 * shape the Artifact publisher wants. Usage: node tools/bundle.js <out.html>
 * The game itself needs no build step: opening index.html directly works.
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = process.argv[2];
if (!out) { console.error('usage: node tools/bundle.js <out.html>'); process.exit(1); }

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => '<script>\n' + fs.readFileSync(path.join(root, src), 'utf8') + '\n</script>');
// keep <title>, <link>, <style>; drop the document wrapper tags.
html = html.replace(/<!doctype html>\s*/i, '').replace(/<\/?html[^>]*>/gi, '').replace(/<\/?head>/gi, '').replace(/<\/?body>/gi, '')
  .replace(/<meta charset[^>]*>\s*/i, '').replace(/<meta name="viewport"[^>]*>\s*/i, '');
// the charset goes back in as the very first bytes: opened straight from disk (dist/) a file without it lets the browser
// guess the encoding, and about one launch in seven showed "Â·" for "·". Under the Artifact wrapper it is a harmless repeat.
fs.writeFileSync(out, '<!DOCTYPE html>\n<meta charset="utf-8">\n' + html.trim() + '\n');
console.log('wrote', out, (html.length / 1024).toFixed(1) + ' KB');
