import view from './teacher.html';
import { Screen, start, call, signOut, num, txt, dow, plan, yearsOf, levelsOf, HELP } from './lib.js';

const mins = (t) => { const m = /(\d+):(\d+)\s*(am|pm)/i.exec(t || ''); return m ? ((Number(m[1]) % 12) + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + Number(m[2]) : 540; };
const mon = (n) => n - ((dow(n) + 6) % 7), week = (m) => txt(m).slice(0, 5) + ' – ' + txt(m + 6);

/** Phone photos are 3 to 8 MB. Make them at most 1600 px wide so the upload is quick; a format the browser cannot open goes as it is. */
async function shrink(file) {
  const read = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
  try {
    const img = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85)); if (b) return { name: file.name, type: 'image/jpeg', data: await read(b) };
  } catch (e) { /* send the original below */ }
  if (file.size > 12e6) throw new Error(file.name + ' is too large. Please choose a JPG photo.');
  return { name: file.name, type: file.type || 'image/heic', data: await read(file) };
}

class Teacher extends Screen {
  constructor(props) {
    super(props); this.view = view; const D = props.data;
    this.today = num(D.today); this.holidays = D.holidays;
    this.state = { classes: D.classes.map((c) => ({ ...c, name: c.khoa, group: c.grp, s: num(c.start), e: num(c.end), from: mins(c.time.split(' - ')[0]), to: mins(c.time.split(' - ')[1]) })), tab: 'calendar', open: null, monday: null, pick: null, pop: false, popup: null, month: null, year: '', level: '', edits: {}, dirty: {}, msg: '', bad: false, markAt: null, markNote: '', photoFor: null, picked: [], phErr: '', busy: '' };
    window.addEventListener('beforeunload', (e) => { if (Object.values(this.state.dirty).some((d) => Object.keys(d).length)) { e.preventDefault(); e.returnValue = ''; } });
  }
  off(n) { return this.holidays.includes(txt(n)); }
  teacherOff(c, n) { return c.off.includes(txt(n)); }
  plan(c) { const L = this.props.data.topics[c.level] || []; return plan(c, L.length ? L : Array(24).fill(''), this.holidays); }
  dates(c) { return this.plan(c).filter((x) => x.no).map((x) => x.n); }
  status(c) { return this.today > c.e ? 'Ended' : this.today < c.s ? 'Not started' : 'Ongoing'; }
  put(id, o) { this.setState({ classes: this.state.classes.map((c) => (c.id === id ? { ...c, ...o } : c)) }); }

  photoBtn(c) { return { photoText: c.photos.length ? 'View class photo' : 'Submit class photo', photo: () => this.setState({ photoFor: c.id, picked: [], phErr: '' }) }; }
  photoVals() {
    const s = this.state, c = s.classes.find((x) => x.id === s.photoFor), sent = c ? c.photos : [], done = sent.length > 0, n = s.picked.length, id = s.photoFor;
    return {
      open: !!c, title: (done ? 'Class photo of ' : 'Submit class photo for ') + id, body: done ? 'Admin has received ' + sent.length + (sent.length === 1 ? ' photo.' : ' photos.') : 'Choose 1 to 5 photos of the whole class at the end of the course. Photos go to the class folder on Google Drive.',
      files: done ? sent.map((u, i) => ({ name: 'photo ' + (i + 1), url: '', link: u, label: 'Remove photo ' + (i + 1), drop: () => this.work('photo', 'removeClassPhoto', [id, u], (r) => this.put(id, { photos: r.photos }), (e) => this.setState({ phErr: e })) }))
        : s.picked.map((p) => ({ name: p.file.name, link: '', url: p.url, label: 'Remove ' + p.file.name, drop: () => this.setState({ picked: s.picked.filter((x) => x !== p) }) })),
      canAdd: !done, note: s.busy === 'photo' ? (done ? 'Removing…' : 'Uploading. This can take a minute on a phone.') : s.phErr || (done ? '' : n ? n + ' of 5 chosen' : 'JPG, PNG or HEIC. Large photos are made smaller for you.'), noteFg: s.phErr && !s.busy ? '#b00020' : '#5b6270',
      pick: (e) => { const add = Array.from(e.target.files || []).filter((f) => !f.type || f.type.startsWith('image/')).map((f) => ({ file: f, url: URL.createObjectURL(f) })), all = [...this.state.picked, ...add]; e.target.value = ''; this.setState({ picked: all.slice(0, 5), phErr: all.length > 5 ? 'Only the first 5 photos are kept.' : '' }); },
      close: () => { if (!s.busy) this.setState({ photoFor: null, picked: [], phErr: '' }); }, closeText: done ? 'Close' : 'Cancel', sendText: s.busy === 'photo' ? 'Uploading…' : n > 1 ? 'Submit ' + n + ' photos' : 'Submit photo',
      send: async () => {
        if (!n) return this.setState({ phErr: 'Choose at least one photo first.' });
        if (s.busy) return;
        this.setState({ busy: 'photo', phErr: '' });
        try {
          const r = await call('submitClassPhoto', id, await Promise.all(s.picked.map((p) => shrink(p.file))));
          this.put(id, { photos: r.photos }); this.setState({ busy: '', photoFor: null, picked: [], popup: { title: 'Photo submitted', body: 'Thank you! The photo of ' + id + ' is saved, and Admin can see it in the class page.' } });
        } catch (e) { this.setState({ busy: '', phErr: e.message }); }
      },
    };
  }
  work(key, fn, args, done, fail) {
    if (this.state.busy) return;
    this.setState({ busy: key });
    call(fn, ...args).then((r) => { this.setState({ busy: '' }); done(r); }, (e) => { this.setState({ busy: '' }); fail(e.message); });
  }
  /** Sends only the cells that changed, so two people on one class do not overwrite each other. */
  save(then) {
    const s = this.state, id = s.open, cur = s.classes.find((c) => c.id === id), dirty = s.dirty[id] || {}, keys = Object.keys(dirty), edits = s.edits[id] || {};
    if (!keys.length) { this.setState({ msg: 'No changes to save', bad: false, popup: null, ...(then || {}) }); return; }
    this.work('save', 'saveAttendance', [id, keys.map((k) => { const [r, i] = k.split('-').map(Number); return { email: cur.people[r].email, session: i + 1, value: String(edits[k]).replace(/\.$/, '') }; })], () => {
      const now = this.state, people = cur.people.map((p, r) => { const m = p.m.slice(); keys.forEach((k) => { const [a, i] = k.split('-').map(Number); if (a === r) m[i] = edits[k]; }); return { ...p, m }; });
      // a cell changed again while the save was running stays unsaved
      const left = Object.fromEntries(Object.entries(now.dirty[id] || {}).filter(([k]) => !(k in dirty) || (now.edits[id] || {})[k] !== edits[k]));
      this.put(id, { people }); this.setState({ dirty: { ...now.dirty, [id]: left }, markNote: '', msg: 'Saved ' + keys.length + (keys.length === 1 ? ' change' : ' changes'), bad: false, popup: null, ...(then || {}) });
    }, (e) => this.setState({ msg: 'Not saved. ' + e, bad: true, popup: null }));
  }
  renderVals() {
    const s = this.state, today = this.today, busy = !!s.busy;
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const monday = s.monday !== null ? s.monday : mon(today), pick = s.pick !== null ? s.pick : today;
    const show = (n) => this.setState({ monday: mon(n), pick: n, pop: false, month: null });
    const label = (c) => c.id + ' — ' + c.name + ', ' + c.group, sub = (c) => c.days + ' ' + c.time + '  ·  ' + c.start + ' – ' + c.end;
    const openClass = (id) => () => { this.setState({ open: id, msg: '', bad: false, pop: false, markAt: null, markNote: '' }); window.scrollTo(0, 0); };

    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const n = monday + i, isToday = n === today, off = this.off(n);
      return {
        name: names[dow(n)] + ' ' + txt(n).slice(0, 5), note: off ? 'Holiday' : '', headBg: isToday ? '#fdeeb8' : '#ffffff', bg: isToday ? '#fff9e3' : off ? '#f6f7fb' : '#ffffff',
        events: off ? [] : s.classes.filter((c) => n >= c.s && n <= c.e && c.dow.includes(dow(n))).map((c, _, day) => {
          const ended = this.status(c) === 'Ended', slot = day.filter((x) => x.from === c.from), w = 100 / slot.length, rest = this.teacherOff(c, n), one = slot.length === 1;
          return { id: one ? c.id : c.id.replace('VNL', 'VNL '), idWrap: one ? 'nowrap' : 'normal', idSize: one ? '14px' : '13px', left: 'calc(' + slot.indexOf(c) * w + '% + 4px)', width: 'calc(' + w + '% - 8px)', label: c.id + ', ' + (rest ? 'teacher off' : c.time), wide: one, pad: one ? '4px 8px' : '4px 5px', time: c.time, sub: rest ? 'Teacher off' : 'Level ' + c.level + (one ? ', ' + c.group : ''), top: c.from - 420 + 1 + 'px', height: Math.max(30, c.to - c.from - 1) + 'px', bg: rest ? 'repeating-linear-gradient(135deg, #eceef4 0 7px, #dfe3ec 7px 14px)' : ended ? '#dfe3ec' : '#1A31B7', fg: rest || ended ? '#434a59' : '#ffffff', open: openClass(c.id) };
        }),
      };
    });
    const emptyWeek = days.every((d) => d.events.length === 0); let near = null, isNext = false;
    if (emptyWeek) { const all = s.classes.flatMap((c) => this.dates(c)), after = all.filter((n) => n > monday + 6), before = all.filter((n) => n < monday); isNext = after.length > 0; near = isNext ? Math.min(...after) : before.length ? Math.max(...before) : null; }

    const m0 = s.pop && s.month !== null ? s.month : (() => { const d = new Date(pick * 864e5); return d.getUTCFullYear() * 12 + d.getUTCMonth(); })();
    const gridStart = mon(Date.UTC(Math.floor(m0 / 12), m0 % 12, 1) / 864e5);
    const monthDays = Array.from({ length: 42 }, (_, i) => {
      const n = gridStart + i, d = new Date(n * 864e5), on = n === pick, inMonth = d.getUTCMonth() === m0 % 12;
      return { day: d.getUTCDate(), aria: txt(n), on, rowBg: mon(n) === mon(pick) ? '#eef0fb' : 'transparent', bg: on ? '#1A31B7' : n === today ? '#fdeeb8' : 'transparent', fg: on ? '#ffffff' : inMonth ? '#231F20' : '#6b7280', weight: on || n === today ? 800 : inMonth ? 700 : 400, pick: () => this.setState({ pick: n, monday, month: d.getUTCFullYear() * 12 + d.getUTCMonth() }) };
    });

    const rank = { 'Not started': 0, Ongoing: 1, Ended: 2 }, isAll = s.tab === 'all';
    const list = s.classes.filter((c) => (!isAll ? this.status(c) === 'Not started' : (!s.year || c.start.slice(-4) === s.year) && (!s.level || c.level === s.level))).sort((a, b) => (isAll ? rank[this.status(a)] - rank[this.status(b)] || b.s - a.s : a.s - b.s) || a.from - b.from);
    const cards = list.map((c) => {
      const st = this.status(c), n = c.people.length;
      return { heading: label(c), sub: sub(c), count: n + (n === 1 ? ' learner' : ' learners'), badge: st, bg: st === 'Ended' ? '#f0f2f7' : '#ffffff', badgeBg: st === 'Ongoing' ? '#e3f7ef' : st === 'Ended' ? '#dfe3ec' : '#fff1e0', badgeFg: st === 'Ongoing' ? '#005448' : st === 'Ended' ? '#434a59' : '#8a4600', join: !!c.meet && st !== 'Ended', canMark: isAll && st !== 'Ended', canView: st === 'Ended', open: openClass(c.id), teams: c.meet, ...this.photoBtn(c) };
    });

    const cur = s.classes.find((c) => c.id === s.open), dirty = s.dirty[s.open] || {}, leftNow = Object.keys(dirty).length;
    let cls = {}, heads = [], learners = [], msg = '', legend = '', msgFg = '#5b6270', markOptions = [], markSession = '', markAll = () => {};
    if (cur) {
      const ended = this.status(cur) === 'Ended', ds = this.dates(cur), id = cur.id, edits = s.edits[id] || {}, isScore = (i) => cur.tests.includes(i);
      const seen = (r, i) => { const x = edits[r + '-' + i]; return x === undefined ? cur.people[r].m[i] || '' : x; };
      const tone = { P: ['#e3f7ef', '#005448'], L: ['#ffe3bf', '#7a3d00'], E: ['#e4e8fb', '#1A31B7'], WS: ['#e4e8fb', '#1A31B7'], U: ['#ffd6dd', '#a3001d'] };
      cls = { teams: cur.meet, heading: label(cur), sub: sub(cur), join: !!cur.meet && !ended, canMark: !ended, ended, ...this.photoBtn(cur) };
      legend = ended ? 'Darker columns hold test scores. This class has ended, so attendance is view only.' : 'Darker columns are tests: type a score from 0 to 10, or E / U if absent.';
      if (cur.people.some((p) => p.m.includes('WS'))) legend = 'WS = Workshop, counted as E. ' + legend;
      if (cur.off.length) legend = 'Off = teacher off, no class. ' + legend;
      msg = s.busy === 'save' ? 'Saving…' : s.msg || (leftNow ? leftNow + (leftNow === 1 ? ' change' : ' changes') + ' not saved' : ''); msgFg = s.busy === 'save' ? '#434a59' : s.bad ? '#b00020' : s.msg ? '#005448' : '#8a4600';
      const cols = []; this.plan(cur).forEach((x) => { if (x.off) cols.push({ off: true, n: x.n }); else if (x.no && x.no <= 24) cols.push({ i: x.no - 1 }); });
      heads = cols.map((k) => (k.off ? { n: 'Off', date: txt(k.n).slice(0, 5), rest: true, plain: false, score: false } : { n: k.i + 1, i: k.i, date: txt(ds[k.i]).slice(0, 5), rest: false, plain: !isScore(k.i), score: isScore(k.i) }));
      learners = cur.people.map((p, r) => {
        const row = Array.from({ length: 24 }, (_, i) => seen(r, i)), count = (k) => row.filter((v) => v === k).length, gone = p.gone;
        return {
          ri: r, row, gone, name: p.name, sub: gone ? 'Dropped out' : p.code, rowBg: gone ? '#f0f2f7' : '#ffffff', rowFg: gone ? '#5b6270' : '#231F20', p: count('P'), l: count('L'), e: count('E') + count('WS'), u: count('U'),
          cells: cols.map((k) => {
            if (k.off) return { v: '', shown: '', aria: '', bg: '#dfe3ec', fg: '#5b6270', isText: true, isSelect: false, isInput: false };
            const i = k.i, v = row[i], t = gone ? null : tone[v], lock = ended || gone, key = r + '-' + i;
            return {
              v, shown: v || '–', aria: p.name + ', session ' + (i + 1), bg: t ? t[0] : gone ? 'transparent' : ds[i] === today && !ended ? '#fff9e3' : isScore(i) ? '#f0f2f7' : 'transparent', fg: gone ? '#5b6270' : t ? t[1] : v ? '#231F20' : '#6b7280',
              isText: lock || v === 'WS', isSelect: !lock && !isScore(i) && v !== 'WS', isInput: !lock && isScore(i),
              set: (ev) => {
                const x = ev.target.value.replace(',', '.').toUpperCase(), now = this.state, d = now.dirty[id] || {};
                if (isScore(i) && !(/^[EU]?$/.test(x) || (/^\d{1,2}(\.\d?)?$/.test(x) && Number(x) <= 10))) { this.forceUpdate(); return; } // puts the old value back
                const left = { ...d }; if ((p.m[i] || '') === x) delete left[key]; else left[key] = 1;
                this.setState({ edits: { ...now.edits, [id]: { ...(now.edits[id] || {}), [key]: x } }, dirty: { ...now.dirty, [id]: left }, msg: '', bad: false, markNote: '' });
              },
            };
          }),
        };
      }).sort((x, y) => Number(x.gone) - Number(y.gone));
      if (!ended) {
        const due = ds.slice(0, 24).filter((n) => n <= today).length; let at = s.markAt === null ? Math.max(0, due - 1) : s.markAt;
        while (at > 0 && isScore(at)) at -= 1;
        markSession = String(at); markOptions = heads.filter((x) => !x.rest).map((x) => ({ v: String(x.i), t: 'Session ' + x.n + ', ' + x.date, i: x.i })).filter((o) => !isScore(o.i));
        markAll = () => {
          const rows = learners.filter((r) => !r.gone), e2 = { ...edits }, d = { ...dirty }; let prev = at - 1, done = 0, skipped = 0;
          while (prev >= 0 && !rows.some((r) => r.row[prev])) prev -= 1;
          rows.forEach((r) => { if (r.row[at]) return; if (prev >= 0 && !r.row[prev]) { skipped += 1; return; } const key = r.ri + '-' + at; d[key] = 1; e2[key] = 'P'; done += 1; });
          this.setState({ edits: { ...s.edits, [id]: e2 }, dirty: { ...s.dirty, [id]: d }, msg: '', bad: false, markNote: 'Marked ' + done + ' as P. Change anyone who was late or absent, then press Save changes.' + (skipped ? ' Skipped ' + skipped + ' with no mark in session ' + (prev + 1) + '.' : '') });
        };
      }
    }
    const leave = (to) => (leftNow ? this.setState({ popup: { leave: to, title: 'Save your changes?', body: leftNow + (leftNow === 1 ? ' change' : ' changes') + ' in ' + s.open + ' not saved yet.' } }) : this.setState(to));
    const go = (tab) => () => leave({ tab, open: null, msg: '', markAt: null, markNote: '', pop: false });
    const tabs = [['calendar', 'My Calendar'], ['all', 'All classes'], ['upcoming', 'Upcoming']].map((t) => ({ label: t[1], go: go(t[0]), current: s.tab === t[0] ? 'page' : 'false', line: s.tab === t[0] ? '#1A31B7' : 'transparent', fg: s.tab === t[0] ? '#1A31B7' : '#5b6270' }));
    const drop = () => { const e = { ...(s.edits[s.open] || {}) }; Object.keys(dirty).forEach((k) => delete e[k]); return e; };
    return {
      me: this.props.me, signOut, busy, saveText: s.busy === 'save' ? 'Saving…' : 'Save changes', noClass: !s.classes.length && !isAll && s.tab !== 'calendar',
      tabs, isCalendar: !cur && s.tab === 'calendar', isList: !cur && s.tab !== 'calendar', isAll, isClass: !!cur,
      weekLabel: week(monday), prevWeek: () => show(monday - 7), nextWeek: () => show(monday + 7), thisWeek: () => show(today),
      popOpen: s.pop, togglePop: () => this.setState({ pop: !s.pop, month: null }), pickLabel: txt(pick), pickAria: 'Choose a date, ' + txt(pick), pickLine: s.pop ? '#1A31B7' : '#c9cedb', viewPicked: () => show(pick), pickWeek: 'Week ' + week(mon(pick)),
      monthLabel: months[m0 % 12] + ' ' + Math.floor(m0 / 12), monthDays, dowNames: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], prevMonth: () => this.setState({ month: m0 - 1 }), nextMonth: () => this.setState({ month: m0 + 1 }), pickToday: () => this.setState({ pick: today, monday, month: null }),
      days, hours: Array.from({ length: 14 }, (_, i) => String(i + 7).padStart(2, '0') + ':00'),
      emptyWeek, emptyText: near === null ? (s.classes.length ? 'No class this week.' : 'You are not the teacher of any class yet. If this looks wrong, ask ' + HELP + '.') : 'No class this week. ' + (isNext ? 'Your next class is on ' : 'Your last class was on ') + txt(near) + '.', hasNear: near !== null, nearLabel: near === null ? '' : 'Show week ' + week(mon(near)), goNear: () => { if (near !== null) show(near); },
      cards, summary: cards.length + (cards.length === 1 ? ' class' : ' classes'), emptyList: cards.length === 0, emptyListText: isAll ? 'No classes match the filters.' : 'No upcoming classes. A new class shows here once Admin assigns it to you.',
      year: s.year, level: s.level, years: yearsOf(s.classes), levels: levelsOf(s.classes), setYear: (e) => this.setState({ year: e.target.value }), setLevel: (e) => this.setState({ level: e.target.value }),
      cls, heads, learners, msg, msgFg, legend, ph: this.photoVals(), popupOpen: !!s.popup, popupTitle: s.popup ? s.popup.title : '', popupBody: s.popup ? s.popup.body : '', closePopup: () => this.setState({ popup: null }),
      back: () => leave({ open: null, msg: '', markAt: null, markNote: '' }), markSession, markOptions, markAll, markNote: s.markNote, setMarkSession: (e) => this.setState({ markAt: Number(e.target.value), markNote: '' }),
      popupLeave: !!(s.popup && s.popup.leave), popupInfo: !(s.popup && s.popup.leave), leaveSave: () => this.save(s.popup.leave), leaveDiscard: () => this.setState({ ...s.popup.leave, popup: null, edits: { ...s.edits, [s.open]: drop() }, dirty: { ...s.dirty, [s.open]: {} } }),
      backLabel: 'Back to ' + (s.tab === 'calendar' ? 'My Calendar' : s.tab === 'all' ? 'All classes' : 'Upcoming'), save: () => this.save(),
    };
  }
}
start(Teacher, 'getTeacherData', 'Teacher page', false);
