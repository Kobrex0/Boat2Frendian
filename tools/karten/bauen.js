'use strict';
// Baut src/karten/<spiel>.json aus: errechneten Regeln (gen.lua), hand.js, inhalt.js, spiele.js und den Dateien des Pakets.
// node bauen.js <Ordner mit geklonten Paketen> <Ordner mit den Ergebnissen von gen.lua> [spiel …]
const fs = require('fs'), path = require('path');
const [packs, out, ...nur] = process.argv.slice(2);
const SP = require('./spiele.js'), HAND = require('./hand.js'), INHALT = require('./inhalt.js'), K = require('../../src/karten.js'), T = require('../../src/tracker-defs.js'), MERKER = require('./merker.js'), VANILLA = require('./vanilla.js'), ZUSATZ = require('./zusatz.js');
const ziel = path.join(__dirname, '../../src/karten'); fs.mkdirSync(ziel, { recursive: true });
const lies = f => { try { return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => l.split('\t')); } catch (e) { return []; } };

function regel(text, items, wo) { // prüfen, Doppeltes und Überflüssiges streichen
  if (text === '') return '';
  let alt = text.split('/').map(a => { const m = {}; a.split(',').filter(Boolean).forEach(t => { const [id, n] = t.split(':'); m[id] = Math.max(m[id] || 0, +n || 1); }); return m; });
  alt.forEach(m => Object.entries(m).forEach(([id, n]) => items.forEach(I => { const it = I.get(id); if (!it) throw new Error(wo + ': unbekanntes Item ' + id); if (n > it.max) throw new Error(wo + ': ' + id + ':' + n + ' ist zu hoch'); })));
  const steckt = (a, b) => Object.entries(a).every(([k, n]) => (b[k] || 0) >= n); // a verlangt höchstens so viel wie b
  alt = alt.filter((b, i) => !alt.some((a, j) => j !== i && steckt(a, b) && (!steckt(b, a) || j < i)));
  return alt.map(m => Object.entries(m).map(([k, n]) => k + (n > 1 ? ':' + n : '')).sort().join(',')).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).join('/');
}
for (const key of Object.keys(SP)) {
  if (nur.length && !nur.includes(key)) continue;
  const S = SP[key], root = path.join(packs, S.q.dir), names = Object.keys(K.SPIELE).filter(n => K.SPIELE[n] === key), items = names.map(n => new Map(T.all[n].items.map(i => [i.id, i])));
  const dat = lies(path.join(out, key + '.maps')), karten = [...new Set(dat.filter(l => l[0] === 'K').map(l => l[1]))], ortDat = [...new Set(dat.filter(l => l[0] === 'L').map(l => l[1]).concat(S.mehr || []))];
  const lesen = f => fs.readFileSync(path.join(root, f), 'utf8'), alle = K.orteLesen(ortDat, lesen);
  const text = new Map(lies(path.join(out, key + '.txt')).map(l => [l[0], l[1] || ''])), pinTxt = lies(path.join(out, key + '.pins')), H = HAND[key] || [], I = INHALT[key] || [];
  const gewaehlt = new Set(S.k.flatMap(x => Array.isArray(x[1]) ? x[1].map(y => y[1]) : [x[1]]));
  const pins = {}, sichtbar = new Map(pinTxt.map(l => [l[0], { ix: l[1].split('|').map(x => +x.split(':')[0]), n: +l[2] }]));
  const roh = {}, offen = [], verweise = {}, wirt = new Map();
  alle.forEach(o => {
    if (pinTxt.length && o.pins.length) { const s = sichtbar.get(o.pfad); if (!s) pins[o.pfad] = []; else if (s.ix.length < o.pins.length) pins[o.pfad] = s.ix; }
    o.teile.forEach(s => {
      if (s.ref || s.pfad in roh) return;
      const h = H.find(([m]) => m.test(s.pfad)); let r = text.size ? text.get(s.pfad) : undefined;
      if (h) { let v = h[1]; if (typeof v === 'function') v = v(s.pfad.match(h[0])); if (v === false) return; if (v !== null) r = v[0] === '&' ? (r == null || r === '?' ? undefined : v.length > 1 ? HAND.und(r, v.slice(1)) : r) : (text.size && r == null ? undefined : v); }
      if (r === undefined) { if (!text.size) offen.push(s.pfad); return; } if (r === '?') { offen.push(s.pfad); return; }
      if (s.wirt) { const w = wirt.get(s.wirt); if (w) { (w[1] = w[1] || []).push([o, s]); return; } wirt.set(s.wirt, [s.pfad]); }
      roh[s.pfad] = r;
    });
  });
  // dasselbe Item an zwei Pins (Dungeon-Karte und Oberwelt): der zweite wird ein Verweis
  for (const [erst, mehr] of wirt.values()) (mehr || []).forEach(([o]) => { (verweise[o.pfad] = verweise[o.pfad] || o.teile.map(s => s.ref || (s.wirt && wirt.has(s.wirt) ? wirt.get(s.wirt)[0] : s.pfad))); });
  if (S.sammeln || HAND.sammeln[key]) for (const [vorn, m] of Object.entries(HAND.sammeln[key])) alle.filter(o => (o.pfad === vorn || o.pfad.startsWith(vorn + '/')) && o.pins.length).forEach(o => { const [ziel, bleibt] = [].concat(m), re = new RegExp('^' + ziel); o.teile.forEach(s => { if (!bleibt || !bleibt.test(s.name)) delete roh[s.pfad]; }); verweise[o.pfad] = Object.keys(roh).filter(p => re.test(p)); });
  const klein = VANILLA(key, packs, roh, MERKER(key, packs, roh)), regeln = [], orte = {}, nr = new Map(), regelNr = r => { if (!nr.has(r)) { nr.set(r, regeln.length); regeln.push(r); } return nr.get(r); };
  for (const [p, r0] of Object.entries(roh)) {
    // Randomizer-Regeln setzen oft eine Startausrüstung voraus: „grund“ ergänzt sie, dazu kommt, was unsere Item-Liste für das verbundene Item verlangt
    const v = klein[p], c = I.find(([m]) => m.test(p)) || (v && [null, v[0], undefined, v[1]]), it0 = c && c[1] && items[0].get(c[1]), g = (HAND.grund[key] || []).find(([m]) => m.test(p));
    let r1 = g && g[1] ? HAND.und(r0, g[1]) : r0;
    if (it0 && !it0.count && c[2] !== 0) { const nd = it0.need[Math.min((c[2] || 1) - 1, it0.need.length - 1)]; if (nd.length) r1 = HAND.und(r1, nd.map(a => a.map(x => x.id + ':' + x.n).join(',')).join('/')); }
    const r = regel(r1, items, key + ' ' + p); 
    let e = regelNr(r);
    if (c && c[1]) { if (!items.some(X => X.has(c[1]))) throw new Error(key + ' Inhalt: ' + c[1]); items.forEach(X => { const it = X.get(c[1]); if (!it) return; if ( (c[2] || 1) > it.max || (c[2] === undefined && !it.count && it.max > 1)) throw new Error(key + ' Inhalt: ' + c[1]); }); e = c[3] > 1 ? [e, c[1], 1, c[3]] : c[2] === 0 || c[2] > 1 ? [e, c[1], c[2]] : [e, c[1]]; }
    orte[p] = e;
  }
  const D = { quelle: { gh: S.q.gh, stand: S.q.stand, lizenz: S.q.lizenz }, dateien: { karten, orte: ortDat }, zusatz: (ZUSATZ[key] || []).map(([name, map, x, y, item, regelText, teile, w]) => { items.forEach(X => { if (item && !X.has(item)) throw new Error(key + ' Zusatz: ' + item); }); return [name, map, x, y, regelNr(regel(regelText || '', items, key + ' ' + name)), item, teile || [name], w || 1]; }), karten: S.k.map(([t, m]) => Array.isArray(m) ? { t, kinder: m.map(([u, n]) => ({ t: u, m: n })) } : { t, m }), pins, verweise, regeln, orte };
  // Was auf keiner gezeigten Karte auftaucht, fliegt raus
  const voll = K.umbauen(D, lesen), zeigt = new Set(); voll.locations.forEach(l => l.children.forEach(c => { if (c.map_locations.length) c.sections.forEach(s => zeigt.add(s.ref || l.name + '/' + c.name + '/' + s.name)); }));
  const ohne = [], ids = new Map(); alle.forEach(o => o.teile.forEach(s => ids.set(s.pfad, o)));
  // Pfad -> neue Kennung über denselben Umbau: der Reihe nach
  const kenn = Object.keys(voll.orte); const paare = []; { const erst = new Set(); alle.forEach(o => o.teile.forEach(s => { if (!s.ref && s.pfad in orte && !erst.has(s.pfad)) { erst.add(s.pfad); paare.push(s.pfad); } })); }
  if (paare.length !== kenn.length) console.log('  Achtung:', key, paare.length, 'Fundorte,', kenn.length, 'nach dem Umbau');
  else paare.forEach((p, i) => { if (!zeigt.has(kenn[i])) { ohne.push(p); delete orte[p]; } });
  const treffer = I.filter(([m]) => !Object.keys(orte).some(p => m.test(p))).map(x => String(x[0]));
  for (const p of Object.keys(pins)) if (!alle.some(o => o.pfad === p && (o.teile.some(s => s.pfad in orte || (s.ref && s.ref in orte)) || verweise[p]))) delete pins[p];
  const M = MERKER(key, packs, orte); if (Object.keys(M).length) D.merker = Object.keys(orte).map(p => M[p] || ''); // gleiche Reihenfolge wie orte
  fs.writeFileSync(path.join(ziel, key + '.json'), '{\n' + Object.entries(D).map(([k, v]) => JSON.stringify(k) + ': ' + (k === 'orte' ? '{\n' + Object.entries(v).map(([p, e]) => JSON.stringify(p) + ':' + JSON.stringify(e)).join(',\n') + '\n}' : k === 'regeln' ? '[\n' + v.map(x => JSON.stringify(x)).join(',\n') + '\n]' : JSON.stringify(v))).join(',\n') + '\n}\n');
  const karteLeer = [...gewaehlt].filter(m => !voll.locations.some(l => l.children.some(c => c.map_locations.length)) ); void karteLeer;
  console.log(key, 'Fundorte', Object.keys(orte).length, 'erkennbar', Object.keys(M).length, 'Regeln', regeln.length, 'mit Item', Object.values(orte).filter(Array.isArray).length, 'ohne Karte', ohne.length, 'offen', offen.length, Math.round(fs.statSync(path.join(ziel, key + '.json')).size / 1024) + ' KB');
  if (process.env.MEHR) { console.log('  offen:', offen.slice(0, 40).join(' | ')); console.log('  ohne Karte:', ohne.slice(0, 30).join(' | ')); console.log('  Inhalt ohne Treffer:', treffer.join(' ')); const zahl = {}; Object.values(orte).forEach(e => { if (Array.isArray(e)) { const k = e[1] + (e[2] > 1 ? ':' + e[2] : ''); zahl[k] = (zahl[k] || 0) + (e[3] || 1); } }); D.zusatz.forEach(z => { zahl[z[5]] = (zahl[z[5]] || 0) + z[6].length * z[7]; }); console.log('  zu viel:', Object.entries(zahl).filter(([k, n]) => { const it = items[0].get(k.split(':')[0]); return n > (it.count ? it.max : 1); }).map(x => x.join(' ')).join(', '), '| gezählt:', items[0].size && [...items[0].values()].filter(i => i.count && zahl[i.id]).map(i => i.id + ' ' + zahl[i.id] + '/' + i.max).join(', ')); }
}
