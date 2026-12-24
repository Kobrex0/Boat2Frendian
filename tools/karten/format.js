// Schreibweise der Dateien in src/karten: ein Fundort bzw. eine Regel je Zeile
"use strict";
module.exports = D => '{\n' + Object.entries(D).map(([k, v]) => JSON.stringify(k) + ': ' + (k === 'orte' ? '{\n' + Object.entries(v).map(([p, e]) => JSON.stringify(p) + ':' + JSON.stringify(e)).join(',\n') + '\n}' : k === 'regeln' ? '[\n' + v.map(x => JSON.stringify(x)).join(',\n') + '\n]' : JSON.stringify(v))).join(',\n') + '\n}\n';
