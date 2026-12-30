// Turns the canvas markup (src/*.html) into Preact view functions and bundles each page.
// Usage: node build.js <build number>
const fs = require('fs'), path = require('path'), esbuild = require('esbuild'), { parseDocument } = require('htmlparser2');
const OUT = path.join(__dirname, 'dist'), BUILD = process.argv[2] || 'dev';
const NO_TEXT = new Set(['table', 'thead', 'tbody', 'tr', 'select', 'optgroup', 'ul', 'ol', 'dl', 'colgroup', 'svg']);
const TYPED = new Set(['text', 'email', 'tel', 'number', 'date', 'time', 'search', '']);

function expr(src, scope) {
  const s = src.trim();
  if (/^(true|false)$/.test(s)) return s;
  if (!/^[\w$]+(\.[\w$]+)*$/.test(s)) throw new Error('Unsupported expression ' + s);
  const head = s.split('.')[0];
  return scope.includes(head) ? s : '_v.' + s;
}
function text(src, scope) { // "a {{b}} c" -> array of parts
  const out = [], re = /\{\{(.*?)\}\}/g; let at = 0, m;
  while ((m = re.exec(src))) { if (m.index > at) out.push(JSON.stringify(src.slice(at, m.index))); out.push(expr(m[1], scope)); at = m.index + m[0].length; }
  if (at < src.length) out.push(JSON.stringify(src.slice(at)));
  return out;
}
function kids(node, scope, parent) {
  const out = [];
  for (const c of node.children) {
    if (c.type === 'comment') continue;
    if (c.type === 'text') {
      let t = c.data;
      if (!t.trim()) { if (/\n/.test(t) || NO_TEXT.has(parent)) continue; t = ' '; } else t = t.replace(/\s*\n\s*/g, ' ');
      out.push(...text(t, scope)); continue;
    }
    out.push(el(c, scope, parent));
  }
  return out;
}
function el(n, scope, parent) {
  const a = n.attribs;
  if (n.name === 'sc-if') { const k = kids(n, scope, parent); return '(' + expr(a.value.replace(/^\{\{|\}\}$/g, ''), scope) + '?' + (k.length === 1 ? k[0] : '_h(_F,null,' + k.join(',') + ')') + ':null)'; }
  if (n.name === 'sc-for') { const k = kids(n, [...scope, a.as], parent); return '(' + expr(a.list.replace(/^\{\{|\}\}$/g, ''), scope) + '||[]).map(' + a.as + '=>' + (k.length === 1 ? k[0] : '_h(_F,null,' + k.join(',') + ')') + ')'; }
  const props = [];
  for (let [k, val] of Object.entries(a)) {
    if (/^hint-/.test(k)) continue;
    const whole = /^\{\{([^{}]*)\}\}$/.exec(val);
    if (k === 'onChange' && (n.name === 'textarea' || (n.name === 'input' && TYPED.has(a.type || '')))) k = 'onInput';
    const v = whole ? expr(whole[1], scope) : /\{\{/.test(val) ? text(val, scope).map((x, i) => (i === 0 && x[0] !== '"' ? '""+' + x : x)).join('+') : JSON.stringify(val);
    props.push(JSON.stringify(k) + ':' + v);
  }
  const k = kids(n, scope, n.name);
  return '_h(' + JSON.stringify(n.name) + ',' + (props.length ? '{' + props.join(',') + '}' : 'null') + (k.length ? ',' + k.join(',') : '') + ')';
}
function compile(file) {
  const doc = parseDocument(fs.readFileSync(file, 'utf8'), { xmlMode: false, lowerCaseTags: false, lowerCaseAttributeNames: false, decodeEntities: true });
  const k = kids(doc, [], '');
  return 'import {h as _h,Fragment as _F} from "preact";\nexport default function view(_v){return ' + (k.length === 1 ? k[0] : '_h(_F,null,' + k.join(',') + ')') + '}\n';
}
const viewPlugin = { name: 'canvas', setup(b) { b.onLoad({ filter: /src\/[a-z]+\.html$/ }, (x) => ({ contents: compile(x.path), loader: 'js' })); } };

fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  for (const p of ['learner', 'teacher', 'admin']) {
    const entry = path.join(__dirname, 'src', p + '.js'); if (!fs.existsSync(entry)) continue;
    await esbuild.build({ entryPoints: [entry], bundle: true, minify: !process.env.DEBUG, charset: 'utf8', target: 'es2019', outfile: path.join(OUT, p + '.js'), plugins: [viewPlugin], define: { BUILD: JSON.stringify(BUILD), DEBUG: process.env.DEBUG ? 'true' : 'false' }, legalComments: 'none', logLevel: 'warning' });
    fs.writeFileSync(path.join(OUT, p + '.css'), fs.readFileSync(path.join(__dirname, 'src/base.css'), 'utf8') + fs.readFileSync(path.join(__dirname, 'src', p + '.css'), 'utf8'));
    console.log(p, Math.round(fs.statSync(path.join(OUT, p + '.js')).size / 1024) + ' KB');
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
