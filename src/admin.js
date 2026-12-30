// Logic of the Admin canvas, on live data. The markup is admin.html.
import view from './admin.html';
import { Screen, start, call, signOut, yearsOf, levelsOf } from './lib.js';
import { WHY, classHtml, remindHtml, endHtml } from './mail.js';
import { readTeachers } from './xlsx.js';

class Admin extends Screen {
constructor(props) {
super(props);
this.view = view; this.writes = 0;
this.spots = { total: { current: null }, todo: { current: null }, compare: { current: null }, term: { current: null } };
const base = this.take(props.data), first = this.classes[0], sel = {};
Object.keys(base.people).forEach((id) => base.people[id].forEach((p) => { if (!p.sent && p.ok) sel[p.key] = true; }));
const now = this.num(this.D.today), live = this.classes.find((c) => now >= this.num(c.start) && now <= this.num(c.end)), past = this.classes.find((c) => now > this.num(c.end));
const wait = this.classes.find((c) => base.people[c.id].some((p) => !p.ok));
this.state = {
...base, view: 'dashboard', sel, open: { [(wait || first || {}).id]: true }, year: '', level: '', status: '', modal: null, tab: '', mopen: { [(live || past || {}).id]: true }, adds: {}, lesOpen: false, lesLevel: '1', lesDraft: '', mailed: {}, mail: null,
cid: first ? first.id : '', cameFrom: 'monitor', editing: null, dfrom: '', dto: '', dterm: '', dcmp: 'prev', dby: 'hour', dchart: 'n', dsort: null, toast: null, busy: '', dlevel: '', cert: null, hover: null, remAll: false, reminded: {}, rem: null, finSent: {}, fin: null,
gv: null, newDay: '', newCampus: '', newAdmin: '', newTeacher: '', form: this.blank(), msg: ''
};
const days = [...this.past, ...this.classes].map((c) => this.num(c.start)), day0 = days.length ? Math.min(...days) : this.num(this.D.today);
this.state.dfrom = this.iso(this.txt(day0)); this.state.dto = this.iso(this.D.today);
}
/** New data from the Sheet. Changes shown early on the screen are now part of it, so they are cleared. */
take(D) {
this.D = D; this.kept = null; this.past = D.past;
this.classes = D.classes.map((c) => ({ ...c, name: c.khoa + ', ' + c.grp })).sort((a, b) => (a.id.slice(4, 8) < b.id.slice(4, 8) ? 1 : a.id.slice(4, 8) > b.id.slice(4, 8) ? -1 : a.id < b.id ? -1 : 1));
return { people: D.people, holidays: [...D.holidays].sort((a, b) => this.num(a) - this.num(b)), offs: {}, over: {}, extra: [], lessons: {} };
}

gaps(m, to) {
const out = []; let n = 0;
for (let i = 0; i < to; i += 1) if (!m[i]) { n += 1; const z = out[out.length - 1]; if (z && z[1] === i) z[1] = i + 1; else out.push([i + 1, i + 1]); }
return !n ? '—' : n === to ? 'All' : out.map((z) => (z[0] === z[1] ? z[0] : z[0] + '–' + z[1])).join(', ');
}
blank() {
const c = this.classes[0];
return { level: '1', group: 'Group 1', course: 'Vietnamese Class Level 1', dow: [1, 3], from: '09:00', to: '10:00', start: '', end: '', endSet: false, min: '10', max: '15', teacher: c ? c.teachers.join(', ') : '', meeting: '', note: '' };
}
num(t) { const p = t.split('/').map(Number); return Date.UTC(p[2], p[1] - 1, p[0]) / 864e5; }
txt(n) { const d = new Date(n * 864e5); return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + d.getUTCFullYear(); }
sessions(c, to) {
let out = 0;
for (let n = this.num(c.start); n <= to; n += 1) if (c.dow.includes((((n + 4) % 7) + 7) % 7) && !this.state.holidays.includes(this.txt(n)) && !c.off.includes(this.txt(n))) out += 1;
return out;
}
mark(id, keys, change, pick) {
const people = { ...this.state.people }, sel = { ...this.state.sel };
people[id] = people[id].map((p) => (keys.includes(p.key) ? { ...p, ...change } : p));
keys.forEach((k) => { sel[k] = pick; });
this.setState({ people, sel });
}
tell(title, body, then) {
if (then) return this.setState({ modal: { title, body, then } });
const id = (this.toastN = (this.toastN || 0) + 1), hold = /^(No |Not |Check|Already|Keep)/.test(title);
clearTimeout(this.toastT); this.setState({ modal: null, toast: { id, title, body, hold } });
if (!hold) this.toastT = setTimeout(() => { if (this.state.toast && this.state.toast.id === id) this.setState({ toast: null }); }, 6000);
}
/** Opening a dialog puts the last notice away, so it never covers the dialog. */
setState(o, done) { super.setState(this.state.toast && !o.toast && ['mail', 'rem', 'fin', 'cert', 'modal'].some((k) => o[k] && !this.state[k]) ? { toast: null, ...o } : o, done); }
/** One save at a time. key marks the button, fn runs on the server, done(answer) updates the screen. */
work(key, fn, args, done) {
if (this.state.busy) return;
this.setState({ busy: key }); this.writes += 1;
call(fn, ...args).then((r) => { this.setState({ busy: '' }); done(r || {}); this.sync(); }, (e) => { this.setState({ busy: '' }); this.tell('Not saved', e.message); });
}
sync() {
clearTimeout(this.syncT); const w = this.writes;
this.syncT = setTimeout(() => call('getAdminData').then((D) => { if (w === this.writes && !this.state.busy) this.setState(this.take(D)); }, () => {}), 1500);
}
componentWillUnmount() { clearTimeout(this.toastT); clearTimeout(this.syncT); }
askRemove(id, picked) {
const keys = picked.filter((p) => p.sent && !p.gone).map((p) => p.key);
if (!keys.length) return { title: 'Nothing to remove', body: picked.some((p) => p.gone) ? 'Learners marked as dropped out stay on the teacher list, in grey.' : 'Please select at least one learner that is already sent.' };
return { title: 'Remove ' + keys.length + ' learner(s) from the teacher list?', body: 'Their status goes back to not sent. Attendance already recorded in Diem_Danh is kept.', ok: 'Remove', go: () => { this.setState({ modal: null }); this.work('remove', 'unsendFromTeacher', [keys], () => { this.mark(id, keys, { sent: false }, true); this.tell('Removed', 'Removed ' + keys.length + ' learner(s) from the teacher list. You can send them again anytime.'); }); } };
}
enrollment(preview) {
const s = this.state, today = this.num(preview);
let nConf = 0, nLeft = 0, nWaitAll = 0, nGoneAll = 0;
const groups = this.classes.map((c) => this.live(c)).filter((c) => {
const ps = this.ppl(c.id), ok = ps.filter((p) => p.ok), sent = ok.filter((p) => p.sent).length;
if (s.year && c.start.slice(-4) !== s.year) return false;
if (s.level && c.level !== s.level) return false;
if (s.status === 'waiting' && ok.length === ps.length) return false;
if (s.status === 'yes' && sent !== ok.length) return false;
if (s.status === 'no' && sent === ok.length) return false;
return true;
}).sort((a, b) => (this.ppl(a.id).some((p) => !p.ok) ? 0 : 1) - (this.ppl(b.id).some((p) => !p.ok) ? 0 : 1)).map((c) => {
const id = c.id, all0 = this.ppl(id), wait = all0.filter((p) => !p.ok), ok = all0.filter((p) => p.ok).sort((a, b) => Number(a.gone) - Number(b.gone));
const nGone = ok.filter((p) => p.gone).length;
const sent = ok.filter((p) => p.sent).length, picked = ok.filter((p) => s.sel[p.key]), wPicked = wait.filter((p) => s.sel[p.key]);
const all = sent === ok.length, none = sent === 0, zero = !all0.length;
nConf += ok.length; nLeft += ok.length - sent; nWaitAll += wait.length; nGoneAll += nGone;
const flip = (p) => () => this.setState({ sel: { ...s.sel, [p.key]: !s.sel[p.key] } });
const flipAll = (list, on) => () => { const sel = { ...s.sel }; list.forEach((p) => { sel[p.key] = on; }); this.setState({ sel }); };
const row = (p) => ({ name: p.name, code: p.code, email: p.email, campus: p.campus, label: 'Select ' + p.name, checked: !!s.sel[p.key], toggle: flip(p), sentText: p.gone ? 'Dropped out' : p.sent ? 'Sent' : '—', sentFg: p.sent && !p.gone ? '#005448' : '#5b6270', rowBg: p.gone ? '#f0f2f7' : '#ffffff', rowFg: p.gone ? '#5b6270' : '#231F20' });
return {
id, open: !!s.open[id], turn: s.open[id] ? 'rotate(90deg)' : 'none',
heading: id + ' — ' + c.name, sub: c.days + ' ' + c.time + '  ·  ' + c.start + ' – ' + c.end,
total: ok.length, dropNote: nGone ? ', ' + nGone + ' dropped out' : '', count: wait.length ? wait.length + ' waiting' : sent + ' of ' + ok.length + ' sent',
badge: zero ? 'No learners yet' : wait.length ? 'Has waiting' : all ? 'Sent to teacher' : none ? 'Not sent' : 'Partially sent',
badgeBg: zero ? '#dfe3ec' : wait.length ? '#e4e8fb' : all ? '#e3f7ef' : none ? '#ffe1e6' : '#fff1e0',
badgeFg: zero ? '#434a59' : wait.length ? '#1A31B7' : all ? '#005448' : none ? '#b00020' : '#8a4600',
nWait: wait.length, noWait: !wait.length, hasWait: wait.length > 0, waitRows: wait.map(row),
waitAll: wPicked.length === wait.length, toggleWait: flipAll(wait, wPicked.length !== wait.length),
waitText: wPicked.length + ' selected',
confirm: () => {
if (!wPicked.length) return this.tell('No registration selected', 'Please select at least one registration.');
const keys = wPicked.map((p) => p.key);
this.work('confirm', 'confirmRegistrations', [keys], () => { this.mark(id, keys, { ok: true }, true); this.openMail(id, 'confirm', { keys, toT: false, toL: true, who: 'l', done: 'Confirmed ' + keys.length + (keys.length === 1 ? ' registration.' : ' registrations.') + ' They are in the roster, ready to send to the teacher.' }); });
},
rows: ok.map(row), allChecked: ok.length > 0 && picked.length === ok.length, toggleAll: flipAll(ok, picked.length !== ok.length),
selText: picked.length ? picked.length + ' selected' : 'Tick learners first',
dropText: picked.length && picked.every((p) => p.gone) ? 'Undo Dropped Out' : 'Mark Dropped Out',
drop: () => {
if (!picked.length) return this.tell('No learner selected', 'Please select at least one learner.');
const undo = picked.every((p) => p.gone), keys = picked.filter((p) => undo || !p.gone).map((p) => p.key), who = keys.length + (keys.length === 1 ? ' learner' : ' learners');
const go = () => { this.setState({ modal: null }); this.work('drop', 'setDroppedOut', [id, keys, !undo], () => { this.mark(id, keys, undo ? { gone: false } : { gone: true, sent: true }, false); this.tell(undo ? 'Back in class' : 'Marked as dropped out', undo ? who + ' back on the active roster of ' + id + '.' : 'Marked ' + who + ' of ' + id + ' as dropped out.'); }); };
this.setState({ modal: undo ? { title: 'Put ' + who + ' back in class?', body: 'They count as active learners again.', ok: 'Undo Dropped Out', go } : { title: 'Mark ' + who + ' as dropped out?', body: 'The teacher still sees them, in grey. Attendance already recorded is kept. They get no certificate unless you approve it.', ok: 'Mark Dropped Out', go } });
},
addMail: s.adds[id] || '', setAdd: (e) => this.setState({ adds: { ...s.adds, [id]: e.target.value } }),
addLearner: () => {
const mail = String(s.adds[id] || '').trim().toLowerCase();
if (!/^[^@\s]+@vus(-etsc)?\.edu\.vn$/.test(mail)) return this.tell('Check the email', 'Use the VUS email, for example namecode@vus.edu.vn.');
if (this.ppl(id).some((p) => p.email.toLowerCase() === mail)) return this.tell('Already in this class', mail + ' is already on the list of ' + id + '.');
this.work('add', 'addLearner', [id, mail], (a) => {
const now = this.state; this.setState({ people: { ...now.people, [id]: [...(now.people[id] || []), a.person] }, sel: { ...now.sel, [a.person.key]: true }, adds: { ...now.adds, [id]: '' } });
this.tell('Learner added', a.person.name + ' is in ' + id + ', not sent to the teacher yet.' + (a.inList ? '' : ' This email is not in the teacher list, so please add the campus and phone in the Sheet.'));
});
},
toggle: () => this.setState({ open: { ...s.open, [id]: !s.open[id] } }),
send: () => {
if (!picked.length) return this.tell('No learner selected', 'Please select at least one learner.');
const keys = picked.map((p) => p.key), again = picked.filter((p) => p.sent).length;
const go = () => { this.setState({ modal: null }); this.work('send', 'sendClassToTeacher', [id, keys], () => { this.mark(id, keys, { sent: true }, false); this.tell('Sent', 'Sent ' + keys.length + ' learner(s) to teacher attendance list for ' + id + '.'); }); };
if (!again) return go();
this.setState({ modal: { title: 'Send again?', body: again + ' learner(s) already sent before. Resending will refresh their info. Existing attendance marks are kept.', ok: 'Send anyway', go } });
},
remove: () => this.setState({ modal: this.askRemove(id, picked) })
};
});
return { groups, empty: groups.length === 0, summary: groups.length + (groups.length === 1 ? ' class, ' : ' classes, ') + (nWaitAll ? nWaitAll + ' waiting, ' : '') + nConf + ' confirmed, ' + (nGoneAll ? nGoneAll + ' dropped out, ' : '') + nLeft + ' not sent yet' };
}
monitor(preview) {
const s = this.state, today = this.num(preview);
const list = this.classes.map((c) => this.live(c));
const running = list.filter((c) => today >= this.num(c.start) && today <= this.num(c.end));
const ended = list.filter((c) => today > this.num(c.end));
const tab = s.tab || (running.length ? 'running' : 'ended'), run = tab === 'running';
const on = ['#1A31B7', '#ffffff', '#1A31B7'], off = ['#ffffff', '#434a59', '#c9cedb'], a = run ? on : off, b = run ? off : on;
return {
isRunning: run, isEnded: !run, noRunning: run && !running.length,
runBg: a[0], runFg: a[1], runBd: a[2], endBg: b[0], endFg: b[1], endBd: b[2],
runLabel: 'Running (' + running.length + ')', endLabel: 'Ended (' + ended.length + ')', asOfText: 'As of ' + this.D.today,
showRunning: () => this.setState({ tab: 'running' }), showEnded: () => this.setState({ tab: 'ended' }),
monitors: (run ? running : ended).map((c) => {
const id = c.id, tot = this.linesOf(c).length, seen = run ? this.lastOf(id) : tot, expected = Math.max(this.sessions(c, today - 1), this.lastOf(id)), E = run ? [] : this.endList(id), need = this.needOf(tot);
const certOf = (key) => { const p = E.find((x) => x.key === key); return !p ? { canSet: false, certText: 'After session ' + tot, certFg: '#5b6270' } : p.base === 'cert' ? { canSet: false, certText: 'Reached 80%', certFg: '#005448' } : { canSet: true, certText: '', certFg: '#005448', ...this.toggleOf(p) }; };
const rows = this.att(id).map((p) => {
const m = Array.from({ length: seen }, (_, i) => p.m[i] || ''), gone = p.gone, n = (k) => m.filter((x) => x === k).length;
let last = 0; m.forEach((x, i) => { if (x) last = i + 1; });
return { name: p.name, code: p.code, campus: p.campus, email: p.email, phone: p.phone || '—', p: n('P'), l: n('L'), e: n('E') + n('WS'), u: n('U'), last: last || '—', lastN: last, m, gone, att: m.filter((x) => this.came(x)).length + '/' + seen, pct: seen ? Math.round((m.filter((x) => this.came(x)).length / seen) * 100) + '%' : '', ...certOf(p.key), rowBg: gone ? '#f0f2f7' : '#ffffff', rowFg: gone ? '#5b6270' : '#231F20' };
}).sort((a, b) => Number(a.gone) - Number(b.gone));
const marked = rows.reduce((m, r) => Math.max(m, r.lastN), 0), late = run && marked < expected, nGone = rows.filter((r) => r.gone).length;
rows.forEach((r) => { r.miss = r.gone ? '—' : this.gaps(r.m, marked); r.missFg = r.miss === '—' ? '#5b6270' : '#b00020'; r.missW = r.miss === '—' ? 400 : 800; });
const holes = rows.some((r) => r.miss !== '—');
return {
id, open: !!s.mopen[id], turn: s.mopen[id] ? 'rotate(90deg)' : 'none',
heading: id + ' — ' + c.name, sub: c.days + ' ' + c.time + '  ·  ' + c.start + ' – ' + c.end,
meta: rows.length + (rows.length === 1 ? ' learner' : ' learners') + (nGone ? ' (' + nGone + ' dropped out), ' : ', ') + (run ? marked + ' of ' + expected + ' due sessions marked' : marked + ' of ' + tot + ' marked'),
badge: !rows.length ? 'No learners sent' : late ? 'Behind schedule' : holes ? 'Missing marks' : 'Attendance up to date', badgeBg: !rows.length ? '#dfe3ec' : late ? '#ffe1e6' : holes ? '#fff1e0' : '#e3f7ef', badgeFg: !rows.length ? '#434a59' : late ? '#b00020' : holes ? '#8a4600' : '#005448',
rows, canRemind: run && this.remindList(id).length > 0, remindText: 'Remind ' + this.remindList(id).length + (this.remindList(id).length === 1 ? ' learner' : ' learners'), remind: () => this.openRemind(id, ''), rule: run ? 'A certificate needs ' + need + ' of ' + tot + ' sessions (80%).' : 'A certificate needs ' + need + ' of ' + tot + ' sessions (80%). Late counts, and so does a test with a score. For anyone below 80%, turn the certificate on if you want them to have it.', certs: () => this.openCert(id, 'survey'), canEnd: !run && E.length > 0, endAll: () => this.openEnd(id, 'cert'), openClass: this.openClass(id, 'monitor'), classNote: c.off.length ? 'Teacher off: ' + c.off.join(', ') : 'No teacher days off',
toggle: () => this.setState({ mopen: { ...s.mopen, [id]: !s.mopen[id] } })
};
})
};
}
all() { return [...this.classes, ...(this.state.extra || [])].map((c) => this.live(c)); }
ppl(id) { return this.state.people[id] || []; }
/** Learners the teacher sees, plus anyone who already has marks. */
att(id) { return this.ppl(id).filter((p) => p.ok && (p.sent || p.m.some(Boolean))); }
lastOf(id) { return this.att(id).reduce((a, p) => p.m.reduce((z, x, i) => (x ? Math.max(z, i + 1) : z), a), 0); }
live(c) {
const s = this.state, d = { ...c, ...((s.over || {})[c.id] || {}) }, off = (s.offs || {})[c.id];
if (off) d.off = off;
if (off || (s.over || {})[c.id] || !d.end) { const p = this.plan(d).filter((x) => x.no); d.end = p.length ? this.txt(p[p.length - 1].n) : d.start; }
return d;
}
linesOf(c) {
return ((this.state.lessons || {})[c.level] || this.D.topics[c.level] || []).map((t) => ({ t, k: /TEST/.test(t) ? 'Test' : /REVIEW/.test(t) ? 'Review' : 'Lesson' }));
}
plan(c, off) {
const skip = off || c.off || [], total = this.linesOf(c).length, out = [], hol = this.state.holidays;
let no = 0;
if (!c.dow.length || !c.start) return out;
for (let n = this.num(c.start), i = 0; no < total && i < 500; n += 1, i += 1) {
if (!c.dow.includes((((n + 4) % 7) + 7) % 7)) continue;
const d = this.txt(n);
if (hol.includes(d)) out.push({ n, holiday: true });
else if (skip.includes(d)) out.push({ n, off: true });
else { no += 1; out.push({ n, no }); }
}
return out;
}
dayName(n) { return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][(((n + 4) % 7) + 7) % 7]; }
openClass(id, from) { return () => this.setState({ view: 'class', cid: id, cameFrom: from || this.state.view }); }
askOff(c, x) {
const off = [...c.off, this.txt(x.n)], next = this.plan(c, off).filter((y) => y.no), now = this.plan(c).filter((y) => y.no), moved = next.find((y) => y.no === x.no);
const last = this.txt(next[next.length - 1].n), was = this.txt(now[now.length - 1].n);
return { title: 'Teacher off on ' + this.txt(x.n) + '?', body: 'Session ' + x.no + ' moves to ' + this.txt(moved.n) + ', and every later session moves one class day. Lessons keep their order. The last session changes from ' + was + ' to ' + last + '.', ok: 'Save day off', go: () => { this.setState({ modal: null }); this.work('off', 'setClassOff', [c.id, off], () => { this.setState({ offs: { ...this.state.offs, [c.id]: off } }); this.openMail(c.id, 'off', { day: this.txt(x.n), done: 'Day off saved. New dates now show in the Teacher view, My Classes and Class Monitor.' }); }); } };
}
classPage(preview) {
const s = this.state, c = this.all().find((x) => x.id === s.cid) || this.all()[0], today = this.num(preview), plan = this.plan(c), lines = this.linesOf(c), last = plan.filter((x) => x.no).pop();
const nOff = plan.filter((x) => x.off).length, nHol = plan.filter((x) => x.holiday).length, ended = last && today > last.n;
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
return {
heading: c.id + ' — ' + c.name, sub: c.days + ' ' + c.time + '  ·  ' + c.start + ' – ' + c.end,
count: plural(lines.length, 'lesson') + ', ' + plural(nOff, 'teacher day') + ' off, ' + plural(nHol, 'holiday') + '. Last session: ' + (last ? this.txt(last.n) : '—') + '.',
back: () => this.setState({ view: s.cameFrom || 'monitor' }), backText: s.cameFrom === 'dashboard' ? 'Back to Dashboard' : s.cameFrom === 'enrollment' ? 'Back to Enrollment Management' : 'Back to Class Monitor',
edit: () => this.setState({ view: 'create', editing: c.id, msg: '', form: this.formOf(c) }),
mail: () => this.openMail(c.id, 'schedule', {}), mailText: ended ? 'Email the teacher' : 'Email the class', certs: () => this.openCert(c.id, 'survey'), canEnd: !!ended && this.att(c.id).length > 0, endAll: () => this.openEnd(c.id, 'cert'), mailed: (s.mailed[c.id] || this.D.log.cls[c.id]) ? 'Last email: ' + (s.mailed[c.id] || this.D.log.cls[c.id]) : 'No email sent yet',
rows: plan.map((x) => {
const d = this.txt(x.n), date = this.dayName(x.n) + ' ' + d, l = x.no ? lines[x.no - 1] : null, past = x.n < today;
return {
date, no: x.no || '', isSession: !!x.no, isGap: !x.no, gap: x.holiday ? 'Holiday, no class' : 'Teacher off, no class', bg: x.no ? (l.k === 'Test' ? '#eef0fb' : '#ffffff') : '#eceef4',
topic: l ? l.t : '', weight: l && l.k !== 'Lesson' ? '800' : '400',
canOff: !!x.no && !past, offLabel: 'Mark ' + d + ' as a teacher day off', off: () => this.setState({ modal: this.askOff(c, x) }),
canUndo: !!x.off && !past, undoLabel: 'Undo the day off on ' + d, undo: () => { const off = c.off.filter((y) => y !== d); this.work('off', 'setClassOff', [c.id, off], () => { this.setState({ offs: { ...this.state.offs, [c.id]: off } }); this.tell('Day off removed', 'The class meets on ' + d + ' again, and later lessons move back one class day.'); }); },
state: past ? (x.no ? 'Done' : '') : x.holiday ? 'From Settings' : ''
};
}),
photo: c.photos ? 'The teacher submitted ' + c.photos + (c.photos === 1 ? ' photo.' : ' photos.') + ' They are in the Class photos folder on Google Drive, and the links are in Lop_Da_Mo.' : ended ? 'No photo yet. The teacher uploads it from the Teacher view, on a phone or a computer.' : 'The teacher can upload it from the Teacher view after the last session, ' + (last ? this.txt(last.n) : '') + '.', askPhoto: !!ended && !c.photos,
remind: () => this.work('photo', 'remindPhoto', [[c.id]], () => this.tell('Reminder sent', 'The teachers of ' + c.id + ' get an email with a link to upload the class photo.'))
};
}
history() {
if (this.kept) return this.kept;
const seen = {}, rows = this.D.rows.map((x) => { const p = x.split('|'); return { cls: p[0], t: p[0].slice(4, 8), lv: p[0][3], who: p[1], old: p[2] === '1', raw: p[3] || '', none: !p[4], m: p[4] || '-'.repeat(24), score: Number(p[5]) || 0, cert: p[6] === 'C' }; });
const site = (c) => c.toUpperCase().replace(/_/g, '-').replace(/^HCM-/, '').replace(/^BD-/, 'BDG-').replace(/^DN-/, 'DNI-'), latest = {};
rows.forEach((r) => { if (r.raw) latest[site(r.raw)] = r.raw; }); rows.forEach((r) => { r.campus = r.raw ? latest[site(r.raw)] : 'No campus'; });
const terms = [...new Set(rows.map((r) => r.t))].sort();
terms.forEach((t) => { const q = rows.filter((r) => r.t === t); q.forEach((r) => { r.fresh = !r.old && !seen[r.who]; }); q.forEach((r) => { seen[r.who] = 1; }); });
const byCert = new Set(rows.filter((r) => r.cert).map((r) => r.t)), heldOf = {};
const marked = new Set(rows.filter((r) => !r.none).map((r) => r.t));
rows.forEach((r) => { r.byCert = byCert.has(r.t); r.none = !marked.has(r.t); let e = 0; for (let i = 0; i < 24; i += 1) if (r.m[i] !== '-') e = i + 1; heldOf[r.cls] = Math.max(heldOf[r.cls] || 0, e); });
const days = {}; rows.forEach((r) => { const d = days[r.cls] || (days[r.cls] = []); for (let i = 0; i < 24; i += 1) if (r.m[i] !== '-' && !d.includes(i)) d.push(i); });
this.kept = { rows, terms, heldOf, days };
return this.kept;
}
termName(t) { return t.slice(2) + '/20' + t.slice(0, 2); }
came(x) { return x === 'P' || x === 'L' || Number(x) > 0; }
needOf(total) { return Math.ceil((total * 4) / 5); }
statOf(r, k) {
const m = r.m.slice(0, k), at = [...m].filter((x) => 'PLT'.includes(x)).length, tot = (this.history().days[r.cls] || []).filter((i) => i < k).length, ok = tot > 0 && at >= this.needOf(tot);
let last = 0, run = 0;
for (let i = 0; i < m.length; i += 1) if ('PLT'.includes(m[i])) last = i + 1;
for (let i = m.length - 1; i >= 0 && 'EUZ-'.includes(m[i]); i -= 1) run += 1;
const away = k < 24 ? run >= 2 : last <= 19 && !ok;
return { at, tot, last, first: 'PL'.includes(m[0]), grp: r.none ? '' : r.byCert ? (r.cert ? 'done' : at ? 'stopped' : 'never') : !at ? 'never' : away ? 'stopped' : ok ? 'done' : 'under' };
}
/** The term to act on: the newest one that has started. */
now() { const today = this.num(this.D.today), t = this.classes.filter((c) => this.num(c.start) <= today).map((c) => c.id.slice(4, 8)).sort(); return t[t.length - 1] || ''; }
dashboard() {
const s = this.state, H = this.history(), lv = s.dlevel, today = this.num(this.D.today), max = 15, NOW = this.now();
const sum = (q, f) => q.reduce((a, x) => a + f(x), 0), cnt = (q, f) => q.filter(f).length, uniq = (q) => new Set(q.map((r) => r.who)).size;
const pc = (a, b) => (b ? Math.round((a / b) * 100) : null), show = (v) => (v === null ? '—' : v + '%'), many = (n, w) => n + ' ' + w + (n === 1 ? '' : /ss$/.test(w) ? 'es' : 's'), g = (q, x) => cnt(q, (r) => r.s.grp === x);
const all = [...this.past, ...this.all()].filter((c) => H.rows.some((r) => r.cls === c.id)).map((c) => ({ ...c, t: c.id.slice(4, 8) })), real = (q) => q.filter((c) => !c.id.endsWith('00')).length;
const heldIn = (t) => Math.max(...all.filter((c) => c.t === t).map((c) => (this.num(c.end) < today || !c.dow ? 24 : Math.min(23, Math.max(this.sessions({ off: [], ...c }, today - 1), this.lastOf(c.id))))));
const back = (t) => { const p = H.terms[H.terms.indexOf(t) - 1]; if (!p) return [0, 0]; const w = new Set(H.rows.filter((r) => r.t === p && (!lv || r.lv === lv)).map((r) => r.who)), now = new Set(H.rows.filter((r) => r.t === t).map((r) => r.who)); return [[...w].filter((x) => now.has(x)).length, w.size]; };
const term = (t, only, at) => {
const cls = all.filter((c) => c.t === t && (!lv || c.level === lv) && (!only || only.has(c.id))), ids = new Set(cls.map((c) => c.id)), held = heldIn(t), k = at === undefined ? held : at;
const rows = H.rows.filter((r) => ids.has(r.cls)).map((r) => ({ ...r, s: this.statOf(r, k) }));
return { t, cls, rows, held, k, run: held < 24, none: !rows.length || rows[0].none, from: Math.min(...cls.map((c) => this.num(c.start))), to: Math.max(...cls.map((c) => this.num(c.end))), people: uniq(rows), fresh: uniq(rows.filter((r) => r.fresh)), back: back(t) };
};
const rate = (q) => { const z = q.filter((r) => !r.byCert && !r.none); return pc(sum(z, (r) => r.s.at), sum(z, (r) => r.s.tot)); };
const left = (q) => g(q, 'never') + g(q, 'stopped');

const key = (iso) => (iso ? this.num(iso.split('-').reverse().join('/')) : 0), day0 = this.num(all.reduce((a, c) => (this.num(c.start) < this.num(a) ? c.start : a), all[0].start));
const from = key(s.dfrom) || day0, to = key(s.dto) || today, inRange = all.filter((c) => (!lv || c.level === lv) && this.num(c.start) >= from && this.num(c.start) <= to), only = new Set(inRange.map((c) => c.id));
const inT = H.terms.filter((t) => inRange.some((c) => c.t === t)), P = inT.map((t) => term(t, only)), Z = P.flatMap((z) => z.rows), D = P.filter((z) => !z.run && !z.none), R0 = P.filter((z) => z.run && !z.none && z.k > 0);
const now = !D.length && R0.length > 0, A = (now ? R0 : D).flatMap((z) => z.rows), solo = P.length === 1 ? P[0] : null;
const T0 = H.terms.filter((t) => all.some((c) => c.t === t && (!lv || c.level === lv))), prevT = solo ? T0[T0.indexOf(solo.t) - 1] : '', yr = /^\d{4}-01-01$/.test(s.dfrom) && s.dto === s.dfrom.slice(0, 4) + '-12-31' ? s.dfrom.slice(2, 4) : '', lastDone = D[D.length - 1];
const pack = (list, name) => ({ name, cls: list.flatMap((z) => z.cls), rows: list.flatMap((z) => z.rows), fin: list.filter((z) => !z.none && (!z.run || now)).flatMap((z) => z.rows) });
const V = solo ? (prevT ? pack([term(prevT, null, solo.run ? solo.k : undefined)], this.termName(prevT)) : null) : yr ? pack(T0.filter((t) => Number(t.slice(0, 2)) === Number(yr) - 1).map((t) => term(t)), '20' + String(Number(yr) - 1).padStart(2, '0')) : null, W = !V && P.length > 1 && lastDone ? pack([lastDone], this.termName(lastDone.t)) : null;
const move = (a, b, unit) => (a > b ? 'Up from ' : a < b ? 'Down from ' : 'Same as ') + (a === b ? V.name : b + unit + ' in ' + V.name), num2 = (a, f) => (V && V.cls.length ? { b: move(a, f(V), ''), bFg: '#5b6270' } : { b: '', bFg: '#5b6270' });
const rateB = (a, f, up) => { if (a === null) return { b: '', bFg: '#5b6270' }; if (V && V.fin.length) { const b = f(V.fin); return b === null ? { b: '', bFg: '#5b6270' } : { b: move(a, b, '%'), bFg: a === b ? '#5b6270' : a > b === up ? '#005448' : '#b00020' }; } return W && W.fin.length ? { b: 'Latest term: ' + show(f(W.fin)), bFg: '#5b6270' } : { b: '', bFg: '#5b6270' }; };
const share = (q, v) => (q.length ? show(pc(v, q.length)) : '—'), mean = (q) => { const z = q.filter((r) => !r.byCert && !r.none); return z.length ? Math.round((sum(z, (r) => r.s.at) / z.length) * 10) / 10 : null; };
const twice = (() => { const o = {}; Z.forEach((r) => { (o[r.who] = o[r.who] || new Set()).add(r.t); }); return Object.values(o).filter((x) => x.size > 1).length; })();
const stays = (q) => g(q, 'done') + g(q, 'under'), stay = stays(A), avg = mean(A), pOf = (f) => (q) => pc(f(q), q.length), okP = pOf((q) => g(q, 'done')), leftP = pOf(left), stayP = pOf(stays);
const joined = [
{ v: real(inRange), t: real(inRange) === 1 ? 'Class' : 'Classes', a: 'in ' + many(P.length, 'term'), ...num2(real(inRange), (z) => real(z.cls)) },
{ v: Z.length, t: 'Registrations', a: (real(inRange) ? Math.round((Z.length / real(inRange)) * 10) / 10 : 0) + ' per class', ...num2(Z.length, (z) => z.rows.length) },
{ v: uniq(Z), t: 'People', a: solo ? solo.fresh + ' new, ' + (solo.people - solo.fresh) + ' returning' : twice + ' joined 2 or more terms', ...num2(uniq(Z), (z) => uniq(z.rows)) }
];
const went = [
{ v: show(rate(A)), t: 'Average attendance', a: avg === null ? 'No sheet on file' : avg + (now ? ' of ' + R0[0].k + ' sessions so far' : ' sessions each'), ...rateB(rate(A), rate, true) },
now ? { v: show(stayP(A)), t: 'Still coming', a: stay + ' of ' + A.length + ' people', ...rateB(stayP(A), stayP, true) } : { v: show(okP(A)), t: 'Reached 80%', a: A.length ? g(A, 'done') + ' of ' + A.length : 'No sheet on file', ...rateB(okP(A), okP, true) },
{ v: show(leftP(A)), t: now ? 'Not coming now' : 'Left early', a: A.length ? left(A) + ' of ' + A.length + (now ? ' people' : '') : 'No sheet on file', ...rateB(leftP(A), leftP, false) }
];
const noFile = P.filter((z) => z.none), runs = P.filter((z) => z.run && !z.none), nNo = sum(noFile, (z) => z.rows.length), nRun = now ? 0 : sum(runs, (z) => z.rows.length);
const base = !Z.length ? '' : now ? 'After ' + many(R0[0].k, 'session') + ' of 24.' + (V ? ' ' + V.name + ' is read at the same session.' : '') : !A.length ? '' : (A.length === Z.length ? '' : 'Results use the ' + A.length + ' registrations with a finished attendance sheet. ' + [nNo ? nNo + ' have no sheet on Google Drive' : '', nRun ? nRun + ' are in ' + runs.map((z) => this.termName(z.t)).join(', ') + ', still running' : ''].filter(Boolean).join(', ') + '. ');
const inFun = (f) => cnt(A, f), late = inFun((r) => ['done', 'under'].includes(r.s.grp) || r.s.last > 8), here = inFun((r) => r.s.grp !== 'never');
const steps = now
? [['Registered', A.length, ''], ['Came at least once', here, 'never came'], ['Still coming', stay, 'missed the last 2 or more'], ['At least 80% so far', g(A, 'done'), 'still coming, under 80%']]
: [['Registered', A.length, ''], ['Came at least once', here, 'never came'], ['Still in class after session 8', late, 'stopped by session 8'], ['Stayed to the end', stay, 'stopped after session 8'], ['Reached 80%', g(A, 'done'), 'stayed, but under 80%']];
const lost = steps.map((x, i) => (i ? steps[i - 1][1] - x[1] : 0)), big = lost.indexOf(Math.max(...lost));
const funnel = steps.map((x, i) => ({ t: x[0], n: x[1], p: share(A, x[1]), w: (A.length ? (x[1] / A.length) * 100 : 0) + '%', lost: i && lost[i] ? '−' + lost[i] + ' ' + x[2] : '', lostFg: i === big ? '#8a4600' : '#5b6270', lostW: i === big ? 800 : 400 }));
const verdict = !A.length ? 'There are no results yet for this period.' : now ? show(stayP(A)) + ' of the learners are still coming after ' + many(R0[0].k, 'session') + '.' : show(okP(A)) + ' of registrations reached 80% of the sessions. ' + show(leftP(A)) + ' left early, and ' + show(pc(A.length - late, left(A))) + ' of those were gone by session 8.';

const infoOf = {}; all.forEach((c) => { infoOf[c.id] = c; });
const hourOf = (r) => { const m = /(\d+):\d+\s*(am|pm)/i.exec((infoOf[r.cls] || {}).time || ''); return m ? (Number(m[1]) % 12) + (/pm/i.test(m[2]) ? 12 : 0) : -1; }, hourT = (h) => (h % 12 || 12) + (h < 12 ? ' am' : ' pm');
const clean = (q) => q.filter((r) => !r.byCert), split = (q, f) => { const o = new Map(); q.forEach((r) => { const k = f(r); if (k === '' || k === -1) return; if (!o.has(k)) o.set(k, []); o.get(k).push(r); }); return [...o.entries()]; };
const site = (x) => (/_/.test(x) ? x : x.replace('-', '_')), cuts = {
hour: ['Start time', split(clean(A), hourOf).sort((a, b) => a[0] - b[0]).map((x) => [hourT(x[0]), x[1]])],
level: ['Level', split(clean(A), (r) => r.lv).sort((a, b) => a[0].localeCompare(b[0])).map((x) => ['Level ' + x[0], x[1]])],
days: ['Days', split(clean(A), (r) => (infoOf[r.cls] || {}).days || '').sort((a, b) => a[0].localeCompare(b[0])).map((x) => [x[0].replace('Tue-Thurs', 'Tue-Thu'), x[1]])],
kind: ['New or returning', split(clean(A), (r) => (r.fresh ? 'New' : 'Returning')).sort((a, b) => a[0].localeCompare(b[0]))],
campus: ['Campus', split(clean(A), (r) => (r.raw ? site(r.campus) : '')).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).slice(0, 8)]
}, by = cuts[s.dby] ? s.dby : 'hour', cutRows = cuts[by][1], thin = cutRows.some((x) => x[1].length < 20);
const chip = (on) => ({ on, bg: on ? '#1A31B7' : '#ffffff', fg: on ? '#ffffff' : '#434a59', bd: on ? '#1A31B7' : '#c9cedb' });

const over = new Set(H.terms.filter((t) => heldIn(t) >= 24)), doneAll = clean(H.rows.filter((r) => over.has(r.t) && !r.none).map((r) => ({ ...r, s: this.statOf(r, 24) }))), own = now ? [] : clean(A), enough = own.length >= 100, src = enough ? own : doneAll;
const four = (r) => [...r.m.slice(0, 4)].filter((x) => 'PLT'.includes(x)).length, q4 = src.filter((r) => four(r) === 4), q2 = src.filter((r) => four(r) <= 2), hrs = split(src, hourOf).filter((x) => x[1].length >= 20).map((x) => [x[0], stayP(x[1]), x[1].length]).sort((a, b) => b[1] - a[1]), nv = src.length ? g(src, 'never') / src.length : 0, learn = [];
if (q4.length >= 20 && q2.length >= 20) learn.push({ head: 'The first 4 sessions decide.', body: 'Came to all 4: ' + show(okP(q4)) + ' reached 80%. Missed 2 or more: ' + show(okP(q2)) + '.', tip: 'Email learners after their first absence in the first 2 weeks.', hasBtn: false });
if (hrs.length > 1 && hrs[0][1] - hrs[hrs.length - 1][1] >= 10) { const z = hrs[hrs.length - 1]; learn.push({ head: hourT(hrs[0][0]) + ' classes keep the most learners.', body: show(hrs[0][1]) + ' stay to the end, against ' + show(z[1]) + ' at ' + hourT(z[0]) + '.', tip: 'Open ' + hourT(hrs[0][0]) + ' classes first next term.', hasBtn: true, act: 'Create a class', go: () => this.setState({ view: 'create', editing: null, msg: '', form: { ...this.blank(), from: String(hrs[0][0]).padStart(2, '0') + ':00', to: String(hrs[0][0] + 1).padStart(2, '0') + ':00' } }) }); }
if (src.length && nv >= 0.05) learn.push({ head: Math.round(nv * 100) + ' in 100 registrations never come.', body: 'A full class of ' + max + ' starts with about ' + Math.round(max * (1 - nv)) + ' people.', tip: 'Let up to ' + Math.floor(max / (1 - nv)) + ' people register for ' + max + ' seats.', hasBtn: false });
const span = (q) => { const t = [...new Set(q.map((r) => r.t))].sort(); return this.termName(t[0]) + ' to ' + this.termName(t[t.length - 1]); };

const few = P.length < 2, at0 = solo ? T0.indexOf(solo.t) : -1, S = few ? (solo ? T0.slice(Math.max(0, at0 - 5), at0).map((t) => term(t)).concat(P) : []) : P;
const kinds = [['done', 'Reached 80%'], ['under', 'Stayed, under 80%'], ['stopped', 'Stopped coming'], ['never', 'Never came']], look = { done: ['#1A31B7', '#ffffff'], under: ['#44C8F5', '#231F20'], stopped: ['#F68B1F', '#231F20'], never: ['#d5d9e4', '#231F20'] };
const parts = (q, min) => kinds.map((z) => { const v = g(q, z[0]), p = q.length ? (v / q.length) * 100 : 0; return { w: p + '%', n: p >= min ? v : '', bg: look[z[0]][0], fg: look[z[0]][1], tip: z[1] + ': ' + v + ' of ' + q.length + ' (' + Math.round(p) + '%)', show: v ? 'flex' : 'none' }; });
const pick = (t) => () => { this.setState({ dterm: t, hover: null }); const el = this.spots.term.current; if (el) el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };
const top = Math.max(20, Math.ceil(Math.max(...S.map((z) => z.people), 1) / 20) * 20), okOf = (z) => (z.none || z.run ? null : pc(g(z.rows, 'done'), z.rows.length)), backOf = (z) => (z.back[1] ? pc(z.back[0], z.back[1]) : null);
const okTop = Math.max(10, ...S.map((z) => okOf(z) || 0)), bkTop = Math.max(10, ...S.map((z) => backOf(z) || 0)), bk = P.reduce((a, z) => [a[0] + z.back[0], a[1] + z.back[1]], [0, 0]), okAll = pc(sum(D, (z) => g(z.rows, 'done')), sum(D, (z) => z.rows.length)), bkAll = pc(bk[0], bk[1]);
const bars = S.map((z, i) => {
const mine = only.size && inT.includes(z.t), ok = okOf(z), b = backOf(z), nm = this.termName(z.t), yr = nm.slice(3), first = !i || this.termName(S[i - 1].t).slice(3) !== yr;
return {
name: nm, mm: S.length > 9 ? nm.slice(0, 2) : nm, yy: first && S.length > 9 ? yr : '', yl: first && S.length > 9 ? '#c9cedb' : 'transparent', ink: mine ? '#ffffff' : '#231F20', go: pick(z.t), fade: mine ? 1 : 0.4, okBg: mine ? '#1A31B7' : '#b6bdd0', bkBg: mine ? '#008385' : '#b6bdd0',
total: z.people, newH: (z.fresh / top) * 100 + '%', retH: ((z.people - z.fresh) / top) * 100 + '%', newN: z.fresh / top > 0.09 ? z.fresh : '', retN: (z.people - z.fresh) / top > 0.09 ? z.people - z.fresh : '', tip: nm + ': ' + z.fresh + ' new, ' + (z.people - z.fresh) + ' returning',
ok: ok === null ? '–' : ok + '%', okH: (ok === null ? 0 : (ok / okTop) * 100) + '%', okTip: nm + ': ' + (z.run ? 'not finished yet' : ok === null ? 'no attendance sheet on Google Drive' : g(z.rows, 'done') + ' of ' + z.rows.length + ' reached 80%'),
bk: b === null ? '–' : b + '%', bkH: (b === null ? 0 : (b / bkTop) * 100) + '%', bkTip: nm + ': ' + (b === null ? 'no earlier term on file' : z.back[0] + ' of ' + z.back[1] + ' learners of the term before came back')
};
});
const cell = (z, t, bg) => ({
name: t, bg, go: pick(z.t), classes: real(z.cls), n: z.rows.length, fresh: show(pc(z.fresh, z.people)) + ' (' + z.fresh + ')', back: z.back[1] ? show(pc(z.back[0], z.back[1])) + ' (' + z.back[0] + ' of ' + z.back[1] + ')' : '—',
rate: z.none || (z.run && !z.k) ? '—' : show(rate(z.rows)), parts: z.none || z.run ? [] : parts(z.rows, 10), gapText: z.none ? 'No attendance sheet' : z.run ? (z.k ? 'Running, ' + many(z.k, 'session') + ' held' : 'Not started yet') : '', isGap: z.none || z.run, hasBar: !z.none && !z.run,
ok: z.none || z.run ? '—' : share(z.rows, g(z.rows, 'done')) + ' (' + g(z.rows, 'done') + ')', left: z.none || z.run ? '—' : share(z.rows, left(z.rows)) + ' (' + left(z.rows) + ')'
});
const tableOf = (list) => list.map((z) => cell(z, this.termName(z.t), inT.includes(z.t) ? '#ffffff' : '#f6f7fb'));
const dRows = D.flatMap((z) => z.rows), total = { classes: real(inRange), n: Z.length, fresh: show(pc(sum(P, (z) => z.fresh), sum(P, (z) => z.people))) + ' (' + sum(P, (z) => z.fresh) + ')', back: bk[1] ? show(bkAll) + ' (' + bk[0] + ' of ' + bk[1] + ')' : '—', rate: show(rate(dRows)), parts: parts(dRows, 7), ok: dRows.length ? share(dRows, g(dRows, 'done')) + ' (' + g(dRows, 'done') + ')' : '—', left: dRows.length ? share(dRows, left(dRows)) + ' (' + left(dRows) + ')' : '—' };

const one = s.dterm && T0.includes(s.dterm) ? s.dterm : inT[inT.length - 1] || T0[T0.length - 1], X = term(one), k = X.k, live = X.run, name = this.termName(one), before = T0[T0.indexOf(one) - 1] || '';
const cmp = s.dcmp === 'prev' ? before : s.dcmp === 'none' || s.dcmp === one || !T0.includes(s.dcmp) ? '' : s.dcmp, Y = cmp ? term(cmp, null, live ? k : undefined) : null, old = cmp ? this.termName(cmp) : '';
const Q0 = X.rows, Q = Q0.filter((r) => !r.none), O = Y ? Y.rows.filter((r) => !r.none) : [], n = k ? Q.length : 0, m = O.length, ids = new Set(X.cls.map((c) => c.id));
const kinds2 = live ? [['done', 'Coming, at least 80% so far'], ['under', 'Coming, under 80%'], ['stopped', 'Missed the last 2 or more'], ['never', 'Never came']] : kinds;
const mix = [...(n ? [{ name, sub: many(n, 'learner'), parts: parts(Q, 5), weight: 800 }] : []), ...(cmp && m ? [{ name: old, sub: many(m, 'learner'), parts: parts(O, 5), weight: 600 }] : [])];
const legend = kinds2.map((z) => ({ t: z[1], bg: look[z[0]][0], a: show(pc(g(Q, z[0]), n)), b: cmp && m ? show(pc(g(O, z[0]), m)) : '' }));
const inS = (q, i) => q.filter((r) => H.heldOf[r.cls] > i), atS = (q, i) => cnt(inS(q, i), (r) => 'PLT'.includes(r.m[i])), pct = (q, i) => { const z = inS(q, i).length; return z ? (atS(q, i) / z) * 100 : 0; }, till = (q, z) => { let e = z; while (e > 0 && !inS(q, e - 1).length) e -= 1; return e; }, path = (q, z) => Array.from({ length: till(q, z) }, (_, i) => ((i + 0.5) / 24) * 100 + ',' + (100 - pct(q, i))).join(' ');
const h = s.hover, hi = h && h.c === 'line' ? h.i : null, tell = (q, i) => (inS(q, i).length ? atS(q, i) + ' of ' + inS(q, i).length + ' (' + Math.round(pct(q, i)) + '%)' : 'no record'), kE = Math.max(till(Q, k), 1);
const line = {
main: path(Q, k), other: cmp ? path(O, 24) : '', read: hi === null ? '' : 'Session ' + (hi + 1) + ': ' + (hi < k ? name + ' ' + tell(Q, hi) : 'not held yet') + (cmp ? ', ' + old + ' ' + tell(O, hi) : ''),
endX: ((kE - 0.5) / 24) * 100 + '%', endY: 100 - pct(Q, kE - 1) + '%', endT: Math.round(pct(Q, kE - 1)) + '%',
cols: Array.from({ length: 24 }, (_, i) => ({ label: 'Session ' + (i + 1) + ', ' + name + ' ' + (i < k ? tell(Q, i) : 'not held yet') + (cmp ? ', ' + old + ' ' + tell(O, i) : ''), tick: [0, 5, 11, 17, 23].includes(i) ? i + 1 : '', bar: hi === i ? '#8b92a3' : 'transparent', show: () => this.setState({ hover: { c: 'line', i } }) }))
};

const isNow = one === NOW, N = T0.includes(NOW) ? (isNow ? X : term(NOW)) : null, nowIds = new Set(N ? N.cls.map((c) => c.id) : []), nowLive = !!N && N.run, prevNow = T0[T0.indexOf(NOW) - 1] || '', mineIn = (L) => L.filter((p) => nowIds.has(p.cid)), R = nowLive ? mineIn(this.remindList('')) : [], full = s.remAll ? R : R.slice(0, 5), todo = [];
if (N && !nowLive) {
const E = mineIn(this.endList('')), open1 = E.filter((p) => p.kind !== 'left' && !p.done && !p.sent), open2 = E.filter((p) => p.kind === 'left' && !p.done && !p.sent), near = E.filter((p) => p.base === 'survey'), okd = cnt(E, (p) => p.approved), best = near[0];
if (near.length) todo.push({ head: many(near.length, 'learner') + ' stayed to the end, under 80%.', body: (okd ? 'You approved ' + okd + '. ' : '') + (best ? cnt(near, (p) => p.at === best.at) + ' came to ' + best.at + ' of ' + best.tot + ' sessions.' : ''), act: 'Choose who', go: () => this.openCert('', 'survey') });
if (open1.length) todo.push({ head: many(open1.length, 'learner') + (open1.length === 1 ? ' has' : ' have') + ' not done the survey.', body: cnt(open1, (p) => p.kind === 'cert') + ' get the certificate right after it.', act: 'Preview emails', go: () => this.openEnd('', 'cert') });
if (open2.length) todo.push({ head: many(open2.length, 'learner') + ' left early, reason unknown.', body: 'One email, 5 answers to pick from.', act: 'Ask why', go: () => this.openEnd('', 'left') });
const fin1 = (r) => r.lv === '1' && (r.s.grp === 'done' || r.s.grp === 'under'), up = uniq(N.rows.filter(fin1)), pre = prevNow ? term(prevNow).rows : [], l1 = new Set(pre.filter(fin1).map((r) => r.who)), l2 = new Set(H.rows.filter((r) => r.t === NOW && r.lv === '2').map((r) => r.who)), hop = [...l1].filter((x) => l2.has(x)).length;
if (up) todo.push({ head: many(up, 'learner') + ' can move up to Level 2.', body: l1.size ? 'Last time, ' + hop + ' of ' + l1.size + ' did.' : 'They stayed to the end of Level 1.', act: 'Copy emails', go: () => { const list = [...new Set(this.classes.filter((c) => c.level === '1' && c.id.slice(4, 8) === NOW).flatMap((c) => this.endList(c.id)).filter((p) => p.base !== 'left' && p.email).map((p) => p.email))]; this.copyText(list.join('; '), 'Emails copied', list.length + ' VUS emails copied. Send them the registration link when the next Level 2 class opens.'); } });
const zero = cnt(N.rows, (r) => r.m[23] === 'Z');
if (zero) todo.push({ head: many(zero, 'final test score') + (zero === 1 ? ' is' : ' are') + ' 0.', body: 'A 0 counts as absent. Ask the teacher to check.', act: 'Check scores', go: () => this.setState({ view: 'monitor' }) });
const bare = this.all().filter((c) => c.id.slice(4, 8) === NOW && (!lv || c.level === lv) && !c.photos).map((c) => c.id);
if (bare.length) todo.push({ head: bare.length + (bare.length === 1 ? ' class has' : ' classes have') + ' no class photo.', body: 'The teacher uploads it.', act: 'Remind teachers', go: () => this.setState({ modal: { title: 'Remind the teachers of ' + many(bare.length, 'class') + '?', body: 'Each class gets one email with a link to the Teacher view, where they upload the photo.', ok: 'Send the reminder', go: () => { this.setState({ modal: null }); this.work('photo', 'remindPhoto', [bare], (a) => this.tell('Reminder sent', 'The teachers of ' + many(a.n, 'class') + ' got an email with the upload link.')); } } }) });
}
const cntIn = (id, f) => cnt(this.ppl(id), f), iso = (x) => this.iso(this.txt(x)), set = (o) => this.setState({ dterm: '', hover: null, ...o });
const spans = [['all', 'All time', iso(day0), iso(today)], ...[...new Set(T0.map((t) => t.slice(0, 2)))].reverse().map((y) => ['y' + y, '20' + y, '20' + y + '-01-01', '20' + y + '-12-31']), ...T0.slice().reverse().map((t) => { const z = term(t); return ['t' + t, this.termName(t), iso(z.from), iso(z.to)]; })];
const spanNow = spans.find((q) => q[2] === s.dfrom && q[3] === s.dto) || (!s.dfrom && !s.dto ? spans[0] : null);
// table: sort and copy
const keys = { t: (z) => z.t, classes: (z) => real(z.cls), n: (z) => z.rows.length, fresh: (z) => pc(z.fresh, z.people), back: (z) => backOf(z), rate: (z) => (z.none || (z.run && !z.k) ? null : rate(z.rows)), ok: (z) => okOf(z), left: (z) => (z.none || z.run ? null : leftP(z.rows)) }, so = s.dsort || { k: 't', d: -1 };
const order = S.slice().sort((a, b) => { const x = keys[so.k](a), y = keys[so.k](b); return x === null ? 1 : y === null ? -1 : (x > y ? 1 : x < y ? -1 : 0) * so.d; });
const table = tableOf(s.allRows ? order : order.slice(0, 8)), heads = Object.fromEntries(Object.keys(keys).map((k1) => [k1, { mark: so.k === k1 ? (so.d > 0 ? '\u00a0↑' : '\u00a0↓') : '', aria: so.k === k1 ? (so.d > 0 ? 'ascending' : 'descending') : 'none', go: () => this.setState({ dsort: { k: k1, d: so.k === k1 ? -so.d : -1 } }) }]));
const sheet = () => { const line1 = (n1, z) => [n1, z.n, z.ok, z.left, z.rate, z.fresh, z.back, z.classes].join('\t'); return ['Term\tRegistrations\tReached 80%\tLeft early\tAverage attendance\tNew learners\tCame back from the term before\tClasses', line1('Total', total), ...order.map((z) => line1(this.termName(z.t), cell(z, '', '')))].join('\n'); };
const copy = () => this.copyText(sheet(), 'Table copied', 'Paste it into Excel or Google Sheets.');
const jump = (k1) => () => { const el = this.spots[k1].current; if (el) el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }, ch = ['n', 'ok', 'bk'].includes(s.dchart) ? s.dchart : 'n', nTodo = nowLive ? R.length : todo.length;
return {
period1: spanNow ? spanNow[0] : 'own', setPeriod: (e) => { const q = spans.find((x) => x[0] === e.target.value); if (q) set({ dfrom: q[2], dto: q[3] }); }, years: spans.filter((q) => q[0][0] === 'y').map((q) => ({ v: q[0], t: q[1] })), termList: spans.filter((q) => q[0][0] === 't').map((q) => ({ v: q[0], t: q[1] })), isOwn: !spanNow, from: s.dfrom, to: s.dto, setFrom: (e) => set({ dfrom: e.target.value }), setTo: (e) => set({ dto: e.target.value }), level: lv, setLevel: (e) => set({ dlevel: e.target.value }),
has: Z.length > 0, empty: !Z.length, emptyHead: from > to ? 'The From date is after the To date' : 'No class starts between these dates', goAll: () => set({ dfrom: iso(day0), dto: iso(today), dlevel: '' }),
period: this.txt(from) + ' – ' + this.txt(to), periodNote: many(P.length, 'term') + ' and ' + many(real(inRange), 'class') + ' started between these two dates' + (lv ? ', Level ' + lv + ' only' : '') + '.',
nav: [['total', 'Total'], ['todo', 'To do' + (N && nTodo ? ' (' + nTodo + ')' : '')], ['compare', 'Compare'], ['term', 'One term']].filter((q) => q[0] !== 'todo' || N || learn.length).map((q) => ({ t: q[1], go: jump(q[0]) })), navNote: this.txt(from) + ' – ' + this.txt(to) + (lv ? ', Level ' + lv : ''), spotTotal: this.spots.total, spotTodo: this.spots.todo, spotCompare: this.spots.compare,
hasNow: !!N, todoHead: 'To do for ' + this.termName(NOW), nowLive, nowEnded: !!N && !nowLive, calm: !!N && !nTodo, calmText: nowLive ? (N.k ? 'No one needs a reminder right now.' : 'The first session is on ' + this.txt(N.from) + '. Nothing to do yet.') : 'Everything is done.', learn, hasLearn: learn.length > 0, learnNote: (enough ? 'From ' + src.length + ' finished registrations, ' + span(src) + '.' : 'Too few results in this period, so this uses all ' + src.length + ' finished registrations.') + ' These are patterns, not proof of cause.',
byTabs: Object.keys(cuts).map((k1) => ({ t: cuts[k1][0], go: () => this.setState({ dby: k1 }), ...chip(by === k1) })), byHead: now ? 'Who is still coming' : 'Who stays to the end', byRows: cutRows.map((x) => { const v = stayP(x[1]); return { t: x[0], p: show(v), n: x[1].length, w: v + '%', bg: x[1].length < 20 ? '#a9b3e3' : '#1A31B7', tip: x[0] + ': ' + stays(x[1]) + ' of ' + x[1].length }; }), byAvg: (stayP(clean(A)) || 0) + '%', byNote: 'The black line is everyone: ' + show(stayP(clean(A))) + '.' + (by === 'campus' ? ' The 8 campuses with the most registrations.' : '') + (thin ? ' Light bars have fewer than 20 registrations.' : ''), byOn: clean(A).length ? 'block' : 'none',
joined, went, base: base + (now ? ' Not coming now means never came, or missed the last 2 sessions or more.' : '80% means 20 of 24 sessions. Left early means never came, or stopped before session 20.'), verdict, funnel, funOn: A.length ? 'block' : 'none', funText: A.length && lost[big] ? 'Biggest drop: ' + lost[big] + ' learners ' + steps[big][2] + '.' : '',
cmpNote: few ? 'Only 1 term is in this period, so the terms before it are shown in a lighter colour.' : 'Click a term to see its classes.',
chTabs: [['n', 'Learners'], ['ok', 'Reached 80%'], ['bk', 'Came back']].map((q) => ({ t: q[1], go: () => this.setState({ dchart: q[0] }), ...chip(ch === q[0]) })), chN: ch === 'n', chOk: ch === 'ok', chBk: ch === 'bk', bars, nBars: bars.length, barFoot: S.length > 9 ? '34px' : '18px', barMin: Math.max(260, bars.length * 33) + 'px', okAvg: okAll === null ? '' : 'Whole period: ' + okAll + '%', okLine: okAll === null ? 'none' : 'block', okAt: (okAll / okTop) * 100 + '%', bkAvg: bkAll === null ? '' : 'Whole period: ' + bkAll + '%', bkLine: bkAll === null ? 'none' : 'block', bkAt: (bkAll / bkTop) * 100 + '%',
table, total, longTable: order.length > 8, wholeTable: !!s.allRows, tableText: s.allRows ? 'Show 8 terms' : 'Show all ' + order.length + ' terms', flipTable: () => this.setState({ allRows: !s.allRows }), h: heads, copy, tableLegend: kinds.map((z) => ({ t: z[1], bg: look[z[0]][0] })),
box: this.spots.term, one, name, oneList: T0.slice().reverse().map((t) => ({ v: t, t: this.termName(t) })), setOne: (e) => this.setState({ dterm: e.target.value, hover: null }), cmp: s.dcmp, setCmp: (e) => this.setState({ dcmp: e.target.value, hover: null }), cmpList: T0.filter((t) => t !== one).slice().reverse().map((t) => ({ v: t, t: this.termName(t) })),
oneNote: this.txt(X.from) + ' – ' + this.txt(X.to) + ', ' + many(real(X.cls), 'class') + ', ' + many(Q0.length, 'registration') + (live ? (k ? '. ' + k + ' of 24 sessions held.' : '. The first session is on ' + this.txt(X.from) + '.') : '.'),
live: isNow && live && k > 0, mix, legend, hasOld: !!cmp && m > 0, oldText: m ? old : '', line, attOn: n ? 'flex' : 'none', noAtt: !n, noAttText: X.none ? 'Google Drive only has the class list of this term, so there are no results to show.' : 'Results appear after the first session.',
note1: !n ? '' : Q.some((r) => r.byCert) ? 'Reached 80% is taken from the certificate list of July 2021. The attendance sheet stops at session ' + Math.max(...[...ids].map((x) => H.heldOf[x] || 0)) + '.' : live ? (cmp ? 'Both terms are read at session ' + k + '.' : '') : 'Stopped coming means no attendance after session 19.',
rows: X.cls.slice().sort((a, b) => a.id.localeCompare(b.id)).map((c) => { const all0 = Q0.filter((r) => r.cls === c.id), q = all0.filter((r) => !r.none), z = live ? [] : q.filter((r) => r.score), canOpen = this.all().some((x) => x.id === c.id && this.num(x.end) < today) || this.all().some((x) => x.id === c.id && live), web = !live && canOpen, yes = web ? this.endList(c.id).filter((p) => p.kind === 'cert').length : 0; return { id: c.id, canOpen, plain: !canOpen, when: c.id.endsWith('00') ? 'Class not recorded in the old file' : c.days.replace('Tue-Thurs', 'Tue-Thu') + ', ' + (c.time ? c.time.slice(0, 7) : 'time not recorded'), n: c.t < '2404' ? all0.length : all0.length + '/' + max, first: n ? show(pc(cnt(q, (r) => r.s.first), q.length)) : '—', parts: n ? parts(q, 6) : [], ok: !q.length || !n ? '—' : live ? g(q, 'done') + g(q, 'under') : g(q, 'done'), rate: n ? show(rate(q)) : '—', score: z.length ? (sum(z, (r) => r.score) / z.length).toFixed(1) : '—', survey: web ? cntIn(c.id, (p) => p.survey) + '/' + q.length : '—', cert: web ? cntIn(c.id, (p) => p.cert) + '/' + yes : '—', open: this.openClass(c.id, 'dashboard') }; }),
okHead: live ? 'Still coming' : 'Reached 80%', todo, 
remind: full.map((p) => ({ name: p.name, cls: p.cid, at: p.at + ' of ' + p.held, why: p.at + ' of ' + p.held + '. ' + p.why, sent: p.sent ? 'Reminded ' + p.sent : '', open: () => this.openRemind('', p.key) })), nRemind: R.length, hasRemind: R.length > 0, noRemind: !R.length, remindAll: () => this.openRemind('', ''), remindText: 'Preview and send to ' + R.filter((p) => !p.sent).length, moreText: s.remAll ? 'Show fewer' : 'Show all ' + R.length, canMore: R.length > 5, more: () => this.setState({ remAll: !s.remAll })
};
}
copyText(text, title, body) {
const ok1 = () => this.tell(title, body), no1 = () => { const a1 = document.createElement('textarea'); a1.value = text; a1.style.position = 'fixed'; a1.style.opacity = '0'; document.body.appendChild(a1); a1.select(); let done1 = false; try { done1 = document.execCommand('copy'); } catch (e) { done1 = false; } a1.remove(); if (done1) ok1(); else this.tell('Not copied', 'This browser blocked the copy.'); };
try { navigator.clipboard.writeText(text).then(ok1, no1); } catch (e) { no1(); }
}
remindList(cid) {
const s = this.state, today = this.num(this.D.today), out = [];
this.classes.map((c) => this.live(c)).filter((c) => (!cid || c.id === cid) && today > this.num(c.start) && today <= this.num(c.end)).forEach((c) => {
const seen = this.lastOf(c.id), plan = this.plan(c).filter((x) => x.no), lines = this.linesOf(c), total = lines.length, need = this.needOf(total);
this.att(c.id).forEach((p) => {
const m = Array.from({ length: seen }, (_, i) => p.m[i] || '');
if (!m.some(Boolean) || p.gone || !p.email) return;
const no = (x) => ['U', 'E', 'WS', '0'].includes(x), at = m.filter((x) => this.came(x)).length, gaps = m.map((x, i) => (no(x) ? i : -1)).filter((i) => i >= 0), miss = gaps.length, left = total - need - miss;
let run = 0, ws = 0, z = m.length - 1; for (; z >= 0 && no(m[z]); z -= 1) if (m[z] === 'WS') ws += 1; else run += 1;
const kind = at === 0 && run >= 2 ? 'never' : run >= 2 ? 'away' : miss >= 3 && left >= 0 ? 'low' : '';
if (!kind) return;
const first = this.firstOf(p.code || p.name), key = p.key, tail = m.slice(z + 1);
out.push({ key, cid: c.id, name: p.name, first, email: p.email, kind, at, miss, run, left, need, total, held: m.length, ws, excused: tail.includes('E'), gaps: gaps.map((i) => ({ n: plan[i] ? plan[i].n : 0, t: this.calm(lines[i].t) })), next: plan.find((x) => x.n >= today), sent: (s.reminded || {})[key] || this.D.log.remind[c.id + '|' + p.email] || '', why: kind === 'never' ? 'Has not come yet' : kind === 'away' ? (ws ? 'Missed ' + run + ', and was at a workshop for ' + ws : 'Missed the last ' + run + ' sessions') : 'Missed ' + miss + ', ' + (left > 0 ? 'can miss ' + left + ' more' : 'cannot miss any more') });
});
});
const order = { never: 1, away: 0, low: 2 };
return out.sort((a, b) => order[a.kind] - order[b.kind] || b.run - a.run || a.name.localeCompare(b.name));
}
firstOf(code) { const x = code.replace(/^(BD|HN|HI|DN|VT)\.(?=[A-Z]{3})/i, '').split(/[. ]/)[0].toLowerCase(); return x.charAt(0).toUpperCase() + x.slice(1); }
calm(t) { return /^[A-Z\d ]+$/.test(t) ? t.charAt(0) + t.slice(1).toLowerCase() : t; }
openRemind(cid, key) { const L = this.remindList(cid); if (!L.length) return; this.setState({ rem: { cid, pick: key || (L.find((p) => !p.sent) || L[0]).key, off: Object.fromEntries(L.filter((p) => (key ? p.key !== key : !!p.sent)).map((p) => [p.key, 1])) } }); }
remindMail(p) {
const c = this.all().find((x) => x.id === p.cid), group = 'Vietnamese class Level ' + c.level + ' – ' + (c.name.split(', ')[1] || 'Group 1'), day = (n) => this.dmy(n).slice(0, -5), next = p.next, topic = next ? this.calm(this.linesOf(c)[next.no - 1].t) : '', ses = (n) => n + (n === 1 ? ' session' : ' sessions');
const lead = {
never: ['You registered for our ' + group + ', but we have not seen you in class yet. The class has had ' + ses(p.held) + ' so far, and you can still join.'],
away: p.excused ? ['Thank you for letting us know that you could not join some of our ' + group + ' sessions. We hope everything is going well, and we would love to have you back.'] : ['We missed you in ' + (p.ws ? 'the recent sessions' : 'the last ' + ses(p.run)) + ' of our ' + group + '. We hope everything is fine, and we would love to have you back.'],
low: ['Teaching schedules change, and you have missed ' + ses(p.miss) + ' of our ' + group + '. Here is where you are now, so you can still get your certificate.']
}[p.kind];
const goal = 'The Certificate of Completion needs ' + p.need + ' of the ' + p.total + ' sessions', chance = p.left > 1 ? '. You can miss ' + p.left + ' more.' : p.left === 1 ? '. You can miss 1 more.' : p.left === 0 ? '. Please come to every session from now on to get it.' : ', so it is out of reach this term. You are still welcome in every session, and you can start again next term.';
return {
subject: p.kind === 'never' ? 'Your place in the Vietnamese class, ' + p.first : p.kind === 'away' ? 'We missed you in the Vietnamese class, ' + p.first : 'Your Vietnamese class and certificate, ' + p.first, hello: 'Dear ' + p.first + ',', lead: lead.map((t) => ({ t })),
atText: p.at + ' of ' + p.held + ' sessions attended', atW: (p.at / Math.max(p.held, 1)) * 100 + '%', goal: goal + chance,
gapsTitle: p.kind === 'never' ? 'What the class has covered' : 'What you missed', gaps: p.gaps.slice(-4).map((x) => ({ d: day(x.n), t: x.t })),
nextText: next ? day(next.n) + ', ' + this.clock(c) : '', topic, hasNext: !!next, options: ['I will be back in the next class.', 'Please send me the recordings of the lessons I missed.', 'I need a different class time.', 'I would like to stop for this term.'].map((t) => ({ t }))
};
}
remindVals() {
const s = this.state, r = s.rem; if (!r) return { open: false };
const L = this.remindList(r.cid), p = L.find((x) => x.key === r.pick) || L[0]; if (!p) return { open: false };
const put = (o) => this.setState({ rem: { ...r, ...o } }), on = L.filter((x) => !r.off[x.key]), i = L.indexOf(p), day = this.D.today;
return {
open: true, title: 'Remind ' + (L.length === 1 ? '1 learner' : L.length + ' learners') + (r.cid ? ' of ' + r.cid : ''),
list: L.map((x) => ({ name: x.name, why: x.why, cls: x.cid, sent: x.sent ? 'Reminded ' + x.sent : '', on: !r.off[x.key], tick: 'Send to ' + x.name, flip: () => put({ off: { ...r.off, [x.key]: r.off[x.key] ? 0 : 1 } }), go: () => put({ pick: x.key }), cur: x === p, bg: x === p ? '#eef0fb' : '#ffffff', line: x === p ? '#1A31B7' : 'transparent' })),
to: p.email || 'No VUS email', ...this.remindMail(p), pos: i + 1 + ' of ' + L.length, prev: () => put({ pick: L[(i + L.length - 1) % L.length].key }), next: () => put({ pick: L[(i + 1) % L.length].key }),
busy: s.busy === 'mail', sendText: s.busy === 'mail' ? 'Sending…' : on.length ? 'Send ' + on.length + (on.length === 1 ? ' email' : ' emails') : 'Send', close: () => this.setState({ rem: null }),
send: () => { if (!on.length) return this.tell('No one selected', 'Tick at least one learner.'); this.work('mail', 'sendPersonalMails', ['remind', on.map((x) => { const m = this.remindMail(x); return { key: x.key, subject: m.subject, html: remindHtml(m, this.D.contact) }; })], (a) => { const now = this.state; this.setState({ rem: null, reminded: { ...now.reminded, ...Object.fromEntries(a.sent.map((k) => [k, a.day])) } }); this.tell(a.failed.length ? 'Not everyone got the email' : a.sent.length === 1 ? 'Reminder sent' : a.sent.length + ' reminders sent', a.failed.length ? a.sent.length + ' sent, ' + a.failed.length + ' not sent. The ones not sent have no date next to their name.' : 'Each learner got their own email.'); }); }
};
}
endList(cid) {
const s = this.state, today = this.num(this.D.today), out = [];
this.classes.map((c) => this.live(c)).filter((c) => (cid ? c.id === cid : c.id.slice(4, 8) === this.now()) && today > this.num(c.end)).forEach((c) => {
const plan = this.plan(c).filter((x) => x.no), tot = this.linesOf(c).length, need = this.needOf(tot);
this.att(c.id).forEach((p) => {
const m = p.m, at = m.filter((x) => this.came(x)).length, key = p.key, pct = Math.round((at / tot) * 100) + '%';
let last = 0; m.forEach((x, i) => { if (this.came(x)) last = i + 1; });
const base = at >= need ? 'cert' : p.gone || last <= 19 ? 'left' : 'survey', approved = (base !== 'cert' && p.approved) || '', kind = approved ? 'cert' : base, done = p.survey || '', sent = (s.finSent || {})[key] || this.D.log.end[c.id + '|' + p.email] || '';
out.push({ key, cid: c.id, level: c.level, group: c.name.split(', ')[1] || 'Group 1', name: p.name, first: this.firstOf(p.code || p.name), email: p.email, reason: p.why, kind, base, approved, at, tot, need, pct, never: !at, lastDay: last && plan[last - 1] ? plan[last - 1].n : 0, done, sent, why: done ? 'Survey done ' + done : p.why && kind === 'left' ? 'Answered: ' + p.why : kind === 'left' ? (at ? 'Came to ' + at + (at === 1 ? ' session' : ' sessions') + (last && plan[last - 1] ? ', last on ' + this.dmy(plan[last - 1].n).slice(4, -5) : '') : 'Never came') : at + ' of ' + tot + ' sessions, ' + pct + (approved ? ', approved by you' : '') });
});
});
return out.sort((a, b) => a.cid.localeCompare(b.cid) || b.at - a.at || a.name.localeCompare(b.name));
}
openCert(cid, tab) { const L = this.endList(cid); if (!L.length) return; this.setState({ cert: { cid, tab: L.some((p) => p.base === tab) ? tab : ['survey', 'left', 'cert'].find((g) => L.some((p) => p.base === g)) } }); }
flipCert(p) { this.work('cert', 'setCertificate', [p.key, !p.approved], (a) => this.setState({ people: { ...this.state.people, [p.cid]: this.ppl(p.cid).map((x) => (x.key === p.key ? { ...x, approved: a.approved } : x)) } })); }
toggleOf(p) { const on = !!p.approved; return { on, swLabel: 'Give ' + p.name + ' a certificate', swText: on ? 'Yes' : 'No', swBg: on ? '#008385' : '#8b92a3', swFg: on ? '#005448' : '#434a59', swAt: on ? 'translateX(18px)' : 'none', flip: () => this.flipCert(p) }; }
certVals() {
const s = this.state, f = s.cert; if (!f) return { open: false };
const L = this.endList(f.cid), names = { survey: 'Stayed, under 80%', left: 'Left early', cert: 'Reached 80%' }, sure = L.filter((p) => p.base === 'cert').length, ok = L.filter((p) => p.approved).length, p0 = L[0];
return {
open: true, title: 'Who gets a certificate' + (f.cid ? ' in ' + f.cid : ' in ' + this.termName(this.now())), rule: 'Everyone who came to at least 80% of the sessions, ' + p0.need + ' of ' + p0.tot + '. Late counts, and so does a test with a score. For anyone below 80%, you decide here. Everyone can do the survey.',
tabs: ['survey', 'left', 'cert'].map((g) => ({ g, n: L.filter((x) => x.base === g).length })).filter((g) => g.n).map((g) => ({ t: names[g.g] + ' (' + g.n + ')', on: f.tab === g.g, bg: f.tab === g.g ? '#1A31B7' : '#ffffff', fg: f.tab === g.g ? '#ffffff' : '#434a59', line: f.tab === g.g ? '#1A31B7' : '#c9cedb', go: () => this.setState({ cert: { ...f, tab: g.g } }) })),
list: L.filter((x) => x.base === f.tab).sort((a, b) => b.at - a.at || a.name.localeCompare(b.name)).map((p) => ({ name: p.name, cid: p.cid, at: p.at, tot: p.tot, pct: p.pct, barBg: p.kind === 'cert' ? '#008385' : '#8fa0f5', canSet: p.base !== 'cert', isSure: p.base === 'cert', okText: p.approved ? 'Approved on ' + p.approved : '', ...this.toggleOf(p) })),
sum: sure + ok + ' of ' + L.length + ' get a certificate: ' + sure + ' reached 80%' + (ok ? ', ' + ok + ' approved by you' : '') + '.',
mail: () => { this.setState({ cert: null }); this.openEnd(f.cid, 'cert'); }, close: () => this.setState({ cert: null })
};
}
openEnd(cid, grp) { const L = this.endList(cid), has = (g) => L.some((p) => p.kind === g); if (!L.length) return; const g = has(grp) ? grp : ['cert', 'survey', 'left'].find(has); this.setState({ fin: { cid, grp: g, pick: '', off: Object.fromEntries(L.filter((p) => p.done || p.sent || (p.kind === 'left' && p.reason) || !p.email).map((p) => [p.key, 1])) } }); }
endMail(p) {
const course = 'Vietnamese class Level ' + p.level + ', ' + p.group, came = p.at + ' of ' + p.tot + ' sessions', next = p.level === '1' ? 'Level 2 comes next. We will email you when registration opens.' : 'We would love to see you in our next courses. We will email you when registration opens.';
const photo = 'Our class photo may be used on VUS media channels. If you prefer not to be shown, please reply to this email and let us know.';
if (p.kind === 'cert') return { subject: 'One step to your Vietnamese class certificate, ' + p.first, hello: 'Dear ' + p.first + ',', lead: [{ t: (p.approved ? 'Thank you for joining the ' + course + '. You came to ' + came + ', and we are happy to give you the Certificate of Completion.' : 'Congratulations on finishing the ' + course + '! You came to ' + came + ', and you have earned the Certificate of Completion.') + ' Thank you for the time and energy you gave to learning Vietnamese.' }], boxTitle: 'How to get your certificate', steps: [{ t: 'Open the survey with your VUS account. It has 16 questions.' }, { t: 'Press Submit. Your certificate opens right away, and a copy goes to this email address.' }], btn: 'Do the survey and get my certificate', after: [{ t: 'Your answers help us make the next classes better. ' + next }, { t: photo }], hasSteps: true, hasBtn: true, hasWhy: false };
if (p.kind === 'survey') return { subject: 'Thank you for learning Vietnamese with us, ' + p.first, hello: 'Dear ' + p.first + ',', lead: [{ t: 'Thank you for joining the ' + course + '. You came to ' + came + ', and we know that is not easy next to a full teaching schedule.' }, { t: 'The Certificate of Completion needs ' + p.need + ' sessions, so we cannot give it to you this time. We hope you will join us again and finish the course.' }], boxTitle: '', steps: [], btn: 'Share my feedback', after: [{ t: 'We would still love to hear from you. The survey has 16 questions, and your answers help us make the next classes easier to follow.' }, { t: 'We will email you when registration opens. ' + photo }], hasSteps: false, hasBtn: true, hasWhy: false };
return { subject: 'We would like to hear from you, ' + p.first, hello: 'Dear ' + p.first + ',', lead: [{ t: p.never ? 'You registered for the ' + course + ', but we did not have the chance to see you in class this time.' : 'Thank you for joining the ' + course + '. We noticed that you could not finish it' + (p.lastDay ? ', and we have not seen you since ' + this.dmy(p.lastDay).slice(4, -5) : '') + '.' }, { t: 'Teaching schedules change, and that is completely fine. Your answer will help us choose better class times and lessons for the next term.' }], boxTitle: p.never ? 'What made it hard to join?' : 'What made it hard to keep coming?', steps: [], btn: '', after: [{ t: 'Everyone in the class can also do the end-of-course survey. You will find it in My Classes when you sign in with your VUS account.' }, { t: 'If you would like to try again, you are very welcome. We will email you when registration opens.' }], hasSteps: false, hasBtn: false, hasWhy: true };
}
endVals() {
const s = this.state, f = s.fin; if (!f) return { open: false };
const L = this.endList(f.cid), grp = L.filter((p) => p.kind === f.grp), p = grp.find((x) => x.key === f.pick) || grp[0]; if (!p) return { open: false };
const put = (o) => this.setState({ fin: { ...f, ...o } }), on = grp.filter((x) => !f.off[x.key]), i = grp.indexOf(p), day = this.D.today;
const info = { cert: ['Certificate', 'They reached 80%, or you approved them. They do the survey, then get the certificate right away.'], survey: ['Survey only', 'They stayed to the end but came to under 80% of the sessions. They can do the survey, with no certificate.'], left: ['Left early', 'We ask for the reason. The answer is saved in the Sheet and shows next to the learner here. They can do the survey too.'] };
return {
open: true, title: 'End-of-course emails' + (f.cid ? ' for ' + f.cid : ''), about: info[f.grp][1],
tabs: ['cert', 'survey', 'left'].map((g) => ({ g, n: L.filter((x) => x.kind === g).length })).filter((g) => g.n).map((g) => ({ t: info[g.g][0] + ' (' + g.n + ')', on: f.grp === g.g, bg: f.grp === g.g ? '#1A31B7' : '#ffffff', fg: f.grp === g.g ? '#ffffff' : '#434a59', line: f.grp === g.g ? '#1A31B7' : '#c9cedb', go: () => put({ grp: g.g, pick: '' }) })),
list: grp.map((x) => ({ name: x.name, why: x.why, cls: x.cid, sent: x.sent ? 'Sent ' + x.sent : '', on: !f.off[x.key], tick: 'Send to ' + x.name, flip: () => put({ off: { ...f.off, [x.key]: f.off[x.key] ? 0 : 1 } }), go: () => put({ pick: x.key }), cur: x === p, bg: x === p ? '#eef0fb' : '#ffffff', line: x === p ? '#1A31B7' : 'transparent' })),
to: p.email || 'No VUS email', ...this.endMail(p), pos: i + 1 + ' of ' + grp.length, prev: () => put({ pick: grp[(i + grp.length - 1) % grp.length].key }), next: () => put({ pick: grp[(i + 1) % grp.length].key }),
reasons: WHY.map((t) => ({ t })),
isCert: f.grp === 'cert', first: p.first, file: 'Certificate - ' + p.name + ' - ' + p.cid + '.pdf',
busy: s.busy === 'mail', sendText: s.busy === 'mail' ? 'Sending…' : on.length ? 'Send ' + on.length + (on.length === 1 ? ' email' : ' emails') : 'Send', close: () => this.setState({ fin: null }),
send: () => { if (!on.length) return this.tell('No one selected', 'Tick at least one learner.'); this.work('mail', 'sendPersonalMails', ['end', on.map((x) => { const m = this.endMail(x); return { key: x.key, subject: m.subject, html: endHtml(m, WHY, this.D.contact) }; })], (a) => { const now = this.state; this.setState({ fin: null, finSent: { ...now.finSent, ...Object.fromEntries(a.sent.map((k) => [k, a.day])) } }); this.tell(a.failed.length ? 'Not everyone got the email' : a.sent.length === 1 ? 'Email sent' : a.sent.length + ' emails sent', a.failed.length ? a.sent.length + ' sent, ' + a.failed.length + ' not sent. The ones not sent have no date next to their name.' : f.grp === 'cert' ? 'Each learner got their own link. The web gives and emails the certificate by itself when the survey is submitted.' : f.grp === 'survey' ? 'Each learner got their own survey link.' : 'When someone answers, the reason shows next to their name here.'); }); }
};
}
settings() {
const s = this.state, S = this.D.settings, bad = (x) => !/^[^@\s]+@vus(-etsc)?\.edu\.vn$/i.test(x);
const keep = (o) => { this.D = { ...this.D, settings: { ...this.D.settings, ...o } }; this.setState({}); };
const ask = (title, body, go) => this.setState({ modal: { title, body, ok: 'Remove', go: () => { this.setState({ modal: null }); go(); } } });
const list = (kind, key, field) => ({
rows: S[key].map((x) => ({ text: x, note: '', label: 'Remove ' + x, remove: () => (kind === 'admin' && S.admins.length === 1 ? this.tell('Keep one admin', 'Add another admin before you remove this one.') : ask('Remove ' + x + '?', kind === 'admin' ? 'This person can no longer open the Admin page. You can add them again later.' : 'You can add it again later. Classes they already teach do not change.', () => this.work('set', 'saveSetting', [kind, x, '', false], () => { keep({ [key]: this.D.settings[key].filter((y) => y !== x) }); this.tell('Removed', x + ' is off the list.'); }))) })),
add: () => { const v = String(s[field] || '').trim().toLowerCase(); if (!v) return this.tell('Not added', 'Type a value first.'); if (bad(v)) return this.tell('Not added', 'Use an email ending in @vus.edu.vn or @vus-etsc.edu.vn.'); if (S[key].includes(v)) return this.tell('Already on the list', v + ' is on the list.'); this.work('set', 'saveSetting', [kind, v, '', true], () => { keep({ [key]: [...this.D.settings[key], v] }); this.setState({ [field]: '' }); this.tell('Added', v + (kind === 'admin' ? ' can open the Admin page now.' : ' is on the list. Put this email in a class to let them see it.')); }); }
});
const admins = list('admin', 'admins', 'newAdmin'), teachers = list('teacher', 'teachers', 'newTeacher'), g = s.gv, before = this.D.rows.filter((r) => this.past.some((c) => r.startsWith(c.id + '|'))).length;
return {
gvText: S.gv - S.gvLeft + ' teachers working' + (S.gvLeft ? ', ' + S.gvLeft + ' left' : '') + '. Last updated ' + (S.gvUpdated ? S.gvUpdated.split('-').reverse().join('/') : '—') + '.',
gvOpen: !!g, gvFile: g ? g.file : '', gvReady: !!g && !!g.sum, gvAdded: g && g.sum ? g.sum.added : '', gvChanged: g && g.sum ? g.sum.changed : '', gvLeftN: g && g.sum ? g.sum.left : '', gvSkipped: g && g.sum ? g.sum.skipped : '', gvNote: !g ? '' : g.err ? g.err : !g.sum ? 'Reading the file and comparing it with the list…' : g.missing.length ? 'The file has no column for: ' + g.missing.join(', ') + '. Those details stay as they are now.' : '', gvBusy: s.busy === 'gv', gvBad: g && g.err ? '#b00020' : '#5b6270',
pickGv: async (e) => {
const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
this.setState({ gv: { file: f.name, missing: [] } });
try { const x = await readTeachers(f), sum = await call('importTeachers', x.list, false); this.setState({ gv: { file: f.name, list: x.list, missing: x.missing, sum } }); } catch (err) { this.setState({ gv: { file: f.name, missing: [], err: err.message } }); }
},
closeGv: () => this.setState({ gv: null }),
saveGv: () => this.work('gv', 'importTeachers', [g.list, true], (a) => { keep({ gv: S.gv + a.added, gvLeft: S.gvLeft + a.left, gvUpdated: this.iso(this.D.today) }); this.setState({ gv: null }); this.tell('Teacher list updated', a.added + ' added, ' + a.changed + ' changed, ' + a.left + ' marked as left.'); }),
oldText: 'Every class held before this web app is already in the Sheet: ' + this.past.length + ' classes and ' + before + ' registrations, back to ' + (this.past.length ? this.past.reduce((a, c) => (this.num(c.start) < this.num(a) ? c.start : a), this.past[0].start).slice(3) : '—') + '.',
lesText: Object.keys(this.D.topics).map((l) => 'Level ' + l + ': ' + this.linesOf({ level: l }).length + ' lessons').join('. ') + '.', lesOpen: s.lesOpen, lesBtn: s.lesOpen ? 'Close' : 'Edit lessons', lesLevels: Object.keys(this.D.topics).map((l) => ({ v: l, t: 'Level ' + l })),
lesToggle: () => this.setState({ lesOpen: !s.lesOpen, lesDraft: this.linesOf({ level: s.lesLevel }).map((x) => x.t).join('\n') }),
lesLevel: s.lesLevel, setLes: (e) => { const l = e.target.value; this.setState({ lesLevel: l, lesDraft: this.linesOf({ level: l }).map((x) => x.t).join('\n') }); },
lesDraft: s.lesDraft, setDraft: (e) => this.setState({ lesDraft: e.target.value }), lesCount: String(s.lesDraft || '').split('\n').filter((x) => x.trim()).length + ' lessons',
saveLes: () => { const names = String(s.lesDraft || '').split('\n').map((x) => x.trim()).filter(Boolean); if (!names.length) return this.tell('Nothing to save', 'Type at least one lesson.'); this.work('les', 'saveLessons', [s.lesLevel, names], () => { this.setState({ lessons: { ...this.state.lessons, [s.lesLevel]: names }, lesOpen: false }); this.tell('Lessons saved', 'Every Level ' + s.lesLevel + ' class now shows these ' + names.length + ' lessons.'); }); },
days: s.holidays.map((d) => ({ text: d, note: this.dayName(this.num(d)), label: 'Remove ' + d, remove: () => ask('Remove the holiday ' + d + '?', 'Class dates after it move one class day earlier.', () => this.work('set', 'saveSetting', ['holiday', d, '', false], () => { this.setState({ holidays: this.state.holidays.filter((x) => x !== d) }); this.tell('Removed', d + ' is a normal day again.'); })) })),
newDay: s.newDay, setDay: (e) => this.setState({ newDay: e.target.value }),
addDay: () => { const p = String(s.newDay || '').split('-'); if (p.length !== 3) return this.tell('Not added', 'Pick a date first.'); const d = p[2] + '/' + p[1] + '/' + p[0]; if (s.holidays.includes(d)) return this.tell('Already on the list', d + ' is on the list.'); this.work('set', 'saveSetting', ['holiday', d, '', true], () => { this.setState({ holidays: [...this.state.holidays, d].sort((a, b) => this.num(a) - this.num(b)), newDay: '' }); this.tell('Holiday added', 'Every class skips ' + d + '.'); }); },
campusText: S.campuses + ' in the list. ' + (S.noName.length ? 'These codes are in use but have no campus name yet.' : 'Every code in use has a name.'), campus: S.noName.map((x) => ({ text: x, note: '', label: 'Add a name for ' + x, remove: () => this.setState({ newCampus: x + ', ' }) })), newCampus: s.newCampus, setCampus: (e) => this.setState({ newCampus: e.target.value }),
addCampus: () => { const p = String(s.newCampus || '').split(','), code = p[0].trim(), name = p.slice(1).join(',').trim(); if (!code || !name) return this.tell('Not added', 'Type the code, a comma, then the campus name.'); this.work('set', 'saveSetting', ['campus', code, name, true], () => { keep({ noName: this.D.settings.noName.filter((x) => x !== code), campuses: this.D.settings.campuses + 1 }); this.setState({ newCampus: '' }); this.tell('Campus saved', code + ' now shows as ' + name + ' in the registration form.'); }); },
admins: admins.rows, newAdmin: s.newAdmin, setAdmin: (e) => this.setState({ newAdmin: e.target.value }), addAdmin: admins.add,
teachers: teachers.rows, newTeacher: s.newTeacher, setTeacherMail: (e) => this.setState({ newTeacher: e.target.value }), addTeacher: teachers.add
};
}
hhmm(t) { const m = /(\d+):(\d+)\s*(am|pm)?/i.exec(t || ''); if (!m) return '09:00'; const h = (Number(m[1]) % 12) + (/pm/i.test(m[3] || '') ? 12 : 0); return String(m[3] ? h : Number(m[1])).padStart(2, '0') + ':' + m[2]; }
iso(d) { const p = d.split('/'); return p[2] + '-' + p[1] + '-' + p[0]; }
formOf(c) { const t = c.time.split(/\s[-–]\s/), g = c.name.split(', '); return { ...this.blank(), level: c.level, group: g[1] || 'Group 1', course: g[0], dow: c.dow, from: this.hhmm(t[0]), to: this.hhmm(t[1]), start: this.iso(c.start), end: '', endSet: false, min: String(c.min), max: String(c.max), note: c.note || '', meeting: '', teacher: c.teachers.join(', ') }; }
teachersOf(c) { return c.teachers; }
learnersOf(id, keys) { return this.ppl(id).filter((p) => p.ok && p.email && (keys ? keys.includes(p.key) : !p.gone)); }
isOver(cid) { const c = this.all().find((x) => x.id === cid); return !!c && this.num(this.D.today) > this.num(c.end); }
openMail(cid, kind, o) { const n = this.isOver(cid) ? 0 : this.learnersOf(cid, o.keys).length; this.setState({ mail: { cid, kind, day: '', keys: null, done: '', note: '', subject: null, ...o, toT: kind !== 'confirm', toL: n > 0, who: kind === 'confirm' ? 'l' : 't' } }); }
dmy(n) { const p = this.txt(n).split('/'); return this.dayName(n) + ' ' + Number(p[0]) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][p[1] - 1] + ' ' + p[2]; }
clock(c) { return c.time.split(/\s[-–]\s/).map((t) => { const p = this.hhmm(t).split(':'), h = Number(p[0]); return (h % 12 || 12) + ':' + p[1] + (h < 12 ? ' AM' : ' PM'); }).join(' – '); }
mailOf(c, m, t) {
const plan = this.plan(c), own = plan.filter((x) => x.no), first = own[0], last = own[own.length - 1], lines = this.linesOf(c), today = this.num(this.D.today);
const group = c.name.split(', ')[1] || 'Group 1', course = 'Vietnamese Language Course Level ' + c.level + ' - ' + group, short = 'level ' + c.level + ' – ' + group, time = this.clock(c), kind = m.kind === 'schedule' && today > last.n ? 'end' : m.kind === 'schedule' && today < first.n ? 'new' : m.kind;
const by = (n) => (n > today ? 'by ' + this.dmy(n) : 'as soon as possible');
const contact = 'Should you have any other concerns, please do not hesitate to contact me.', moved = 'The Teams link stays the same. Kindly find the new dates below.';
let subject, before, notes = [], after = [contact], title = 'Course outline', from = 0, table = true;
if (kind === 'off') {
const d = this.num(m.day), was = this.plan(c, c.off.filter((x) => x !== m.day)).find((x) => x.n === d), no = was ? was.no : 1, now = own[no - 1];
const what = '“' + lines[no - 1].t + '” moves to ' + this.dmy(now.n) + ', and every later lesson moves by one class day. The course now ends on ' + this.dmy(last.n) + '.';
subject = '[Update] ' + course + ': no class on ' + this.dmy(d); title = 'New dates'; from = d;
before = t ? ['Your day off on ' + this.dmy(d) + ' is confirmed.', what, moved] : ['Our teacher is away on ' + this.dmy(d) + ', so there will be no class on that day. We are sorry for any inconvenience.', what, moved];
} else if (kind === 'change') {
subject = '[Update] ' + course + ' [' + time + ']'; before = ['There is a change in the schedule of this class. Kindly find below the amended information.'];
if (!t) after = ['We are sorry for any inconvenience. ' + contact];
} else if (kind === 'end') {
table = false; subject = course + ': class photo and test scores';
before = ['Hope this email finds you well.', 'Thank you for teaching our Vietnamese Language course ' + short + '. Before we close the class, please kindly:'];
notes = ['Submit the class photo in the Teacher view.', 'Check that every learner has a final test score, or E / U if they were absent.'];
} else if (kind === 'schedule') {
subject = course + ': class schedule'; before = ['Kindly find below the latest schedule of our course.'];
} else if (t) {
subject = 'New Vietnamese Language Class in ' + this.dmy(first.n).slice(-8) + ' - Level ' + c.level + ' - ' + group;
before = ['Hope this email finds you well.', 'Following up on our conversations, I am sending you the details of the upcoming Vietnamese class as follows:'];
notes = ['Sign in the Teams link at least 5 minutes before the class starts.', 'Check students’ attendance and provide feedback (if any) in the Teacher view.', 'Please log in to Teams with your VUS account. This is required for you to have admin access.'];
after = ['For any urgent support, please contact ' + this.D.contact.sign.replace(/\s*\(.*/, '').split(' ').pop() + ' (phone number ' + this.D.contact.phone + ').', 'Please kindly reply to my email ' + by(first.n - 3) + ' as agreed to all terms mentioned.', 'Should you have any other concerns, feel free to contact me.'];
} else {
subject = 'Welcome to ' + course + ' [' + time + ']';
before = ['Welcome to our Vietnamese Language course ' + short + '.', 'I am sending the details of our course starting from ' + this.dmy(first.n) + ' as below.', 'Please kindly read through this email before joining the class.'];
after = ['Please kindly confirm your availability for this course ' + by(first.n - 2) + ' so we can set up the class.', 'We look forward to hearing from you. ' + contact, 'See you soon in our class.'];
}
const P = (list) => list.map((x) => ({ t: x }));
return { subject, hello: t ? 'Dear Teacher,' : 'Dear Learner,', before: P(before), notes: P(notes), hasNotes: notes.length > 0, notesTitle: kind === 'end' ? '' : 'Important notes before and after this class:', after: P(after), title2: title, table,
facts: [{ k: 'Class', v: c.id }, { k: 'Start date', v: this.dmy(first.n) }, { k: 'End date', v: this.dmy(last.n) }, { k: 'Course length', v: Math.ceil(own.length / c.dow.length) + ' weeks - 1 hour/session' }, { k: 'Time', v: c.days + ' [' + time + ']' }],
rows: plan.filter((x) => x.n >= from).map((x) => ({ date: this.dayName(x.n) + ' ' + this.txt(x.n).slice(0, 5), text: x.no ? lines[x.no - 1].t : x.holiday ? 'Holiday, no class' : 'Teacher off, no class', fg: x.no ? '#231F20' : '#5b6270' })) };
}
mailVals() {
const s = this.state, m = s.mail; if (!m) return { open: false };
const c = this.all().find((x) => x.id === m.cid), t = m.who === 't', x = this.mailOf(c, m, t), T = this.teachersOf(c), over = this.isOver(c.id), L = over ? [] : this.learnersOf(c.id, m.keys), put = (o) => this.setState({ mail: { ...m, ...o } });
const n = (m.toT ? T.length : 0) + (m.toL ? L.length : 0), plural = (k, w) => k + ' ' + w + (k === 1 ? '' : 's'), tab = (on) => (on ? { bg: '#1A31B7', fg: '#ffffff', line: '#1A31B7', on: true } : { bg: '#ffffff', fg: '#434a59', line: '#c9cedb', on: false });
const who = [m.toT ? plural(T.length, 'teacher') : '', m.toL ? plural(L.length, 'learner') : ''].filter(Boolean).join(' and ');
return {
open: true, never: false, title: 'Email ' + c.id, done: m.done, hasDone: !!m.done, ...x, subject: m.subject === null ? x.subject : m.subject, setSubject: (e) => put({ subject: e.target.value }), note: m.note, setNote: (e) => put({ note: e.target.value }), hasNote: !!String(m.note).trim(),
toT: m.toT, flipT: () => put({ toT: !m.toT }), tText: plural(T.length, 'teacher'), tNote: T.join(', '),
toL: m.toL, flipL: () => put({ toL: !m.toL }), noL: !L.length, lText: over ? 'Learners' : plural(L.length, 'learner'), lNote: L.length ? (m.keys ? 'The learners you just confirmed, in BCC' : 'Everyone except dropouts, in BCC') : over ? 'Each one gets their own email in End-of-course emails.' : 'No learners yet. They get this email when you confirm their registration.',
tabT: { ...tab(t), go: () => put({ who: 't', subject: null }) }, tabL: { ...tab(!t), go: () => (over ? (this.setState({ mail: null }), this.openEnd(c.id, 'cert')) : put({ who: 'l', subject: null })) },
meet: c.meet === false ? 'Not added yet. Paste the Teams invitation in Edit class details.' : 'Join on Microsoft Teams', meetFg: c.meet === false ? '#b00020' : '#1A31B7',
sendText: n ? 'Send to ' + n + (n === 1 ? ' person' : ' people') : 'Send', close: () => this.setState({ mail: null }),
busy: s.busy === 'mail',
send: () => {
if (!n) return this.tell('No one selected', 'Tick teachers, learners or both.');
const T1 = this.mailOf(c, m, true), L1 = this.mailOf(c, m, false), sub = (y, mine) => (m.subject !== null && mine ? m.subject : y.subject), html = (y) => classHtml(y, String(m.note || '').trim(), c.meet, this.D.contact);
this.work('mail', 'sendClassMail', [c.id, { toT: m.toT, toL: m.toL && L.length > 0, keys: m.keys, subjectT: sub(T1, t), subjectL: sub(L1, !t), htmlT: html(T1), htmlL: html(L1) }], (a) => { this.setState({ mail: null, mailed: { ...this.state.mailed, [c.id]: a.day + ', ' + a.who } }); this.tell('Email sent', a.who.charAt(0).toUpperCase() + a.who.slice(1) + ' of ' + c.id + ' got the email. ' + this.D.contact.cc + ' is in CC.'); });
}
};
}
createForm() {
const s = this.state, v = s.form, edit = s.editing, ids = this.all().map((c) => c.id).concat(this.past.map((c) => c.id));
const yy = v.start ? v.start.slice(2, 4) : '--', mm = v.start ? v.start.slice(5, 7) : '--', prefix = 'VNL' + v.level + yy + mm;
const top = ids.filter((x) => x.startsWith(prefix)).reduce((m, x) => Math.max(m, Number(x.slice(prefix.length)) || 0), 0);
const seq = v.start ? String(top + 1).padStart(2, '0') : '--';
const set = (k) => (e) => this.setState({ form: { ...v, [k]: e.target.value }, msg: '' });
const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], start = v.start ? v.start.split('-').reverse().join('/') : '';
const eve = start ? this.txt(this.num(start) - 1) : '', days = v.dow.map((d) => names[d]).join('-'), ap = (t) => { const h = Number(t.slice(0, 2)); return String(h % 12 || 12).padStart(2, '0') + t.slice(2) + (h < 12 ? 'am' : 'pm'); }, time = ap(v.from) + ' - ' + ap(v.to);
const base = edit ? this.all().find((x) => x.id === edit) : null, draft = { id: edit || '_new', level: v.level, dow: v.dow, start, off: base ? base.off : [] }, lines = this.linesOf(draft);
const plan = start && v.dow.length ? this.plan(draft) : [], own = plan.filter((x) => x.no), last = own[own.length - 1], hol = plan.filter((x) => x.holiday).length, link = (/https:\/\/teams\.microsoft\.com\/\S+/.exec(v.meeting) || [''])[0];
const autoEnd = last ? this.iso(this.txt(last.n)) : '', endIso = v.endSet ? v.end : autoEnd, endN = endIso ? this.num(endIso.split('-').reverse().join('/')) : 0, cut = own.filter((x) => x.n > endN), extra = [];
if (last) for (let n = last.n + 1; n <= endN && extra.length < 60; n += 1) if (v.dow.includes((((n + 4) % 7) + 7) % 7) && !s.holidays.includes(this.txt(n))) extra.push(n);
const fits = !!last && !!endIso && !cut.length && !extra.length, names1 = cut.map((x) => lines[x.no - 1].t), day = (n) => this.dayName(n) + ' ' + this.txt(n);
const fit = !last ? '' : !endIso ? 'Pick the last day.' : cut.length ? (cut.length === 1 ? '1 lesson does' : cut.length + ' lessons do') + ' not fit before ' + this.txt(endN) + ': ' + names1.slice(0, 3).join(', ') + (names1.length > 3 ? ' and ' + (names1.length - 3) + ' more' : '') + '.' : extra.length ? 'The lessons end on ' + this.txt(last.n) + '. ' + (extra.length === 1 ? '1 class day after that has' : extra.length + ' class days after that have') + ' no lesson.' : '';
return {
f: {
...v, msg: s.busy === 'class' ? 'Saving…' : s.msg, isNew: !edit, isEdit: !!edit, saving: s.busy === 'class', cancel: edit ? 'class' : '', title: edit ? 'Edit class' : 'Create Class', okText: edit ? 'Save changes' : 'Create Class', idTitle: edit ? 'Class ID' : 'New Class ID',
newId: edit || (v.start ? prefix + seq : 'Pick a start date'), pLevel: 'L' + (edit ? edit[3] : v.level), pYear: edit ? edit.slice(4, 6) : yy, pMonth: edit ? edit.slice(6, 8) : mm, pSeq: edit ? edit.slice(8) : seq,
closeText: eve ? 'Last day to register: ' + eve : 'Registration closes the day before.',
dayBtns: [[[1, 3], 'Mon - Wed (2-4)'], [[2, 4], 'Tue - Thu (3-5)']].map(([d, name]) => { const on = v.dow.join() === d.join(); return { name, on, bg: on ? '#1A31B7' : '#ffffff', fg: on ? '#ffffff' : '#434a59', line: on ? '#1A31B7' : '#c9cedb', flip: () => this.setState({ form: { ...v, dow: d }, msg: '' }) }; }),
end: endIso, setEnd: (e) => this.setState({ form: { ...v, end: e.target.value, endSet: true }, msg: '' }), endHint: v.endSet ? '' : last ? 'Filled in for you. You can change it.' : '',
fits, bad: !!last && !fits, fitText: fit, useText: last ? 'Use ' + this.txt(last.n) : '', useEnd: () => this.setState({ form: { ...v, end: '', endSet: false }, msg: '' }),
okLine: fits ? lines.length + ' lessons fit, from ' + day(own[0].n) + ' to ' + day(last.n) + (hol ? ', ' + hol + (hol === 1 ? ' holiday' : ' holidays') + ' skipped' : '') + '.' + (s.holidays.some((d) => d.endsWith(start.slice(-4))) ? '' : ' No ' + start.slice(-4) + ' holidays in Settings yet.') : '',
outTitle: 'Course outline, Level ' + v.level, outNote: last ? 'Made from your dates. Lessons come from Settings.' : 'Pick the class days and the first day to see it.',
outRows: plan.map((x) => ({ date: day(x.n).slice(0, 9), text: x.no ? lines[x.no - 1].t : x.holiday ? 'Holiday, no class' : 'Teacher off, no class', fg: x.no && x.n > endN ? '#b00020' : x.no ? '#231F20' : '#5b6270', weight: x.no && lines[x.no - 1].k !== 'Lesson' ? '800' : '400' })),
linkText: link ? 'Link found: ' + link.slice(0, 60) + (link.length > 60 ? '…' : '') : 'The Join link is picked out for you.',
back: () => this.setState(edit ? { view: 'class', editing: null, msg: '' } : { view: 'enrollment', msg: '' }),
setLevel: (e) => { const l = e.target.value; this.setState({ form: { ...v, level: l, course: 'Vietnamese Class Level ' + l }, msg: '' }); },
setGroup: set('group'), setCourse: set('course'), setFrom: set('from'), setTo: set('to'), setStart: set('start'), setMin: set('min'), setMax: set('max'), setTeacher: set('teacher'), setMeeting: set('meeting'), setNote: set('note')
},
submit: (e) => {
e.preventDefault();
const need = [['group', 'Group'], ['course', 'Course name'], ['from', 'Starts at'], ['to', 'Ends at'], ['start', 'First day'], ['teacher', 'Teacher emails']];
const miss = need.filter((n) => !String(v[n[0]]).trim()).map((n) => n[1]);
if (!v.dow.length) miss.push('Class days');
if (miss.length) return this.setState({ msg: 'Please fill in: ' + miss.join(', ') + '.' });
if (v.to <= v.from) return this.setState({ msg: 'Ends at must be later than Starts at.' });
if (!fits) return this.setState({ msg: fit });
const send = { level: v.level, group: v.group, course: v.course, days, time, start, end: this.txt(last.n), min: v.min, max: v.max, teacher: v.teacher, meeting: v.meeting, note: v.note };
const data = { ...draft, teachers: v.teacher.toLowerCase().split(/[,;\s]+/).filter(Boolean), meet: edit ? (link ? true : base.meet) : !!link, end: this.txt(last.n), level: v.level, name: v.course + ', ' + v.group, days, dow: v.dow, time, start, min: Number(v.min) || 10, max: Number(v.max) || 15, note: v.note };
if (edit) {
const moved = base.start !== start || base.dow.join() !== v.dow.join() || base.time.replace(/\s/g, '') !== time.replace(/\s/g, '');
return this.work('class', 'updateClass', [edit, send], () => { this.setState({ view: 'class', editing: null, msg: '', over: { ...this.state.over, [edit]: { ...data, id: edit } } }); this.openMail(edit, moved ? 'change' : 'schedule', { done: 'Class details saved.' }); });
}
this.work('class', 'createNewClass', [send], (a) => {
const now = this.state; this.setState({ msg: '', extra: [...now.extra, { ...data, id: a.id, off: [], photos: 0, tests: [] }], people: { ...now.people, [a.id]: [] }, view: 'class', cid: a.id, cameFrom: 'enrollment', form: this.blank() });
this.openMail(a.id, 'new', { done: 'Class ' + a.id + ' created. Registration is open until ' + eve + '.' });
});
}
};
}
renderVals() {
const s = this.state, preview = this.D.today;
const m = s.modal;
const en = s.view === 'enrollment', mo = s.view === 'monitor' || (s.view === 'class' && s.cameFrom === 'monitor'), da = s.view === 'dashboard', st = s.view === 'settings', on = (x) => (x ? '#1A31B7' : 'transparent'), ink = (x) => (x ? '#1A31B7' : '#5b6270');
return {
isEnroll: en, isMonitor: s.view === 'monitor', isCreate: s.view === 'create', isTabs: s.view !== 'create', isDash: da, isClass: s.view === 'class', isSettings: st,
dash: da ? this.dashboard() : {}, k: s.view === 'class' ? this.classPage(preview) : {}, st: st ? this.settings() : {}, em: this.mailVals(), rm: this.remindVals(), fn: this.endVals(), ct: this.certVals(), mainW: da || s.view === 'monitor' ? '1240px' : '1040px',
daCur: da ? 'page' : 'false', stCur: st ? 'page' : 'false', daLine: on(da), daFg: ink(da), stLine: on(st), stFg: ink(st),
goDash: () => this.setState({ view: 'dashboard' }), goSettings: () => this.setState({ view: 'settings' }),
enCur: en ? 'page' : 'false', moCur: mo ? 'page' : 'false',
enLine: en ? '#1A31B7' : 'transparent', enFg: en ? '#1A31B7' : '#5b6270', moLine: mo ? '#1A31B7' : 'transparent', moFg: mo ? '#1A31B7' : '#5b6270',
goEnroll: () => this.setState({ view: 'enrollment', msg: '' }), goMonitor: () => this.setState({ view: 'monitor' }), goCreate: () => this.setState({ view: 'create', editing: null, msg: '', form: this.blank() }),
...(en ? this.enrollment(preview) : {}), ...(s.view === 'monitor' ? this.monitor(preview) : {}), ...(s.view === 'create' ? this.createForm() : {}),
year: s.year, level: s.level, status: s.status,
setYear: (e) => this.setState({ year: e.target.value }), setLevel: (e) => this.setState({ level: e.target.value }), setStatus: (e) => this.setState({ status: e.target.value }),
toastOn: !!s.toast && !m, toastCls: s.mail || s.rem || s.fin || s.cert ? 'toast up' : 'toast', toast: s.toast ? { ...s.toast, bg: s.toast.hold ? '#fff1e0' : '#ffffff', line: s.toast.hold ? '#F68B1F' : '#008385', wait: () => clearTimeout(this.toastT), close: () => this.setState({ toast: null }) } : {}, modalOpen: !!m, modalAsk: !!(m && m.go), modalTitle: m ? m.title : '', modalBody: m ? m.body : '', modalOkText: m && m.ok ? m.ok : 'Close',
modalOk: () => { if (m && m.go) m.go(); else this.setState({ modal: null, ...((m && m.then) || {}) }); },
closeModal: () => this.setState({ modal: null }),
me: this.props.me, signOut, lessonLevels: Object.keys(this.D.topics).map((l) => ({ v: l, t: 'Level ' + l })), years: yearsOf(this.all()), levels: levelsOf(this.all()), lvls: levelsOf([...this.past, ...this.all()]), cc: this.D.contact.cc, sign: this.D.contact.sign, working: !!s.busy && s.busy !== 'mail' && s.busy !== 'class'
};
}
}
start(Admin, 'getAdminData', 'Admin page', false);
