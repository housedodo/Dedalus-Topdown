// stores.js: print every sprite store the game loads as JSON on stdout, for tools/export_sprites.py and
// tools/import_sprites.py. Loads the generated stores in game order WITHOUT src/overrides.js, so you get the base art.
//   node tools/stores.js            -> {characters:{key:{src,...meta}}, ui:{key:{src}}, props, carpets, icons}
global.window = global; global.DD = {};
const path = require('path'), R = (f) => require(path.join(__dirname, '..', 'src', f));
R('tiles.js'); R('uiart.js'); R('sprites.js'); R('itsprites.js');
const wrap = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, typeof v === 'string' ? { src: v } : v]));
process.stdout.write(JSON.stringify({
  characters: wrap(DD.spriteData), ui: wrap(DD.uiArt), props: wrap(DD.propData), carpets: wrap(DD.carpetData), icons: wrap(DD.iconData),
}));
