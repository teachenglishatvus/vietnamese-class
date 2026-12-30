// Reads the first useful sheet of an .xlsx or .csv file in the browser. Text only, which is all a teacher list needs.
import { unzipSync, strFromU8 } from 'fflate';

const xml = (t) => new DOMParser().parseFromString(t, 'application/xml'), all = (n, tag) => Array.from(n.getElementsByTagNameNS('*', tag));
const colNo = (ref) => { let n = 0; for (const ch of ref.replace(/\d/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

function sheets(buf) {
  const z = unzipSync(new Uint8Array(buf), { filter: (f) => /sharedStrings\.xml$|worksheets\/sheet\d+\.xml$/.test(f.name) }), sst = Object.keys(z).find((k) => /sharedStrings/.test(k));
  const words = sst ? all(xml(strFromU8(z[sst])), 'si').map((si) => all(si, 't').map((t) => t.textContent).join('')) : [];
  return Object.keys(z).filter((k) => /worksheets/.test(k)).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((k) => all(xml(strFromU8(z[k])), 'row').map((r) => {
    const out = []; all(r, 'c').forEach((c, i) => { const t = c.getAttribute('t'), v = all(c, t === 'inlineStr' ? 't' : 'v')[0], at = c.getAttribute('r') ? colNo(c.getAttribute('r')) : i; out[at] = !v ? '' : t === 's' ? words[Number(v.textContent)] || '' : v.textContent; }); return Array.from(out, (x) => String(x || '').trim());
  }));
}
function csv(text) {
  const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',', rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i += 1) { const ch = text[i]; if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i += 1; } else q = false; } else cell += ch; } else if (ch === '"') q = true; else if (ch === sep) { row.push(cell.trim()); cell = ''; } else if (ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; } else if (ch !== '\r') cell += ch; }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); } return [rows];
}
const plain = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const HEAD = { name: /full ?name|ho (va )?ten|ten gv|ten giao vien|^name|teacher name|^ten$/, code: /ma gv|ma giao vien|teacher code|teacher id|^code|ma nv/, campus: /campus|co so|center|centre/, phone: /phone|sdt|dien thoai|mobile/ };

/** [{ email, name, code, campus, phone }] from a teacher list, whatever the column order. */
export async function readTeachers(file) {
  if (/\.xls$/i.test(file.name)) throw new Error('This is an old Excel file (.xls). Open it in Excel, save it as .xlsx, then upload it again.');
  let books; try { books = /\.csv$/i.test(file.name) ? csv((await file.text()).replace(/^\ufeff/, '')) : sheets(await file.arrayBuffer()); } catch (e) { throw new Error('This file could not be read. Save it as .xlsx or .csv, then upload it again.'); }
  let best = null;
  books.forEach((rows) => {
    const hits = {}; rows.forEach((r) => r.forEach((v, i) => { if (/^[^@\s]+@vus(-etsc)?\.edu\.vn$/i.test(v)) hits[i] = (hits[i] || 0) + 1; }));
    const col = Object.keys(hits).sort((a, b) => hits[b] - hits[a])[0]; if (col !== undefined && (!best || hits[col] > best.n)) best = { rows, col: Number(col), n: hits[col] };
  });
  if (!best) throw new Error('No VUS emails were found in this file. It needs a column with emails ending in @vus.edu.vn.');
  const first = best.rows.findIndex((r) => /@vus/i.test(r[best.col] || '')), at = {};
  for (let i = first - 1; i >= 0 && i >= first - 5; i -= 1) best.rows[i].forEach((v, c) => { Object.keys(HEAD).forEach((k) => { if (at[k] === undefined && c !== best.col && HEAD[k].test(plain(v))) at[k] = c; }); });
  if (at.name === undefined) throw new Error('The column with the teacher names was not found. Its title should be Full name or Họ tên.');
  const list = best.rows.slice(first).filter((r) => r[at.name] || r[best.col]).map((r) => { const o = { email: (r[best.col] || '').toLowerCase() }; Object.keys(HEAD).forEach((k) => { o[k] = at[k] === undefined ? '' : r[at[k]] || ''; }); return o; });
  return { list, missing: ['code', 'campus', 'phone'].filter((k) => at[k] === undefined) };
}
