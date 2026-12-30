import { h } from 'preact';
import view from './learner.html';
import { WHY } from './mail.js';
import { Screen, GoogleBox, start, call, saved, signOut, num, txt, needOf, lines, yearsOf, levelsOf } from './lib.js';

class Learner extends Screen {
  constructor(props) {
    super(props);
    this.view = view; this.surveyBox = { current: null };
    const t = props.data.teacher || {};
    this.state = {
      data: props.data, me: props.me, loading: false, busy: '', view: 'home', detail: '', tab: 'Ongoing', year: '', level: '', signBack: null,
      survey: null, answers: {}, tried: false, modal: null,
      fullName: t.name || '', code: t.code || '', campus: t.campus || '', phone: t.phone || '', why: null,
    };
    this.fromLink();
  }
  /** Links in the emails: ?survey=<class> opens that survey, ?a=<answer>&why=<signature> opens the question about leaving. */
  fromLink() {
    const q = new URLSearchParams(location.search), s = this.state;
    if (q.get('why')) Object.assign(s, { view: 'why', why: { token: q.get('why'), n: Number(q.get('a')) || 0, more: '', done: false } });
    else if (q.get('survey')) { this.wantSurvey = q.get('survey'); if (s.me) this.openWanted(s.data, s); else Object.assign(s, { view: 'signin', signBack: { view: 'my', tab: 'Completed' } }); }
    if (location.search) history.replaceState(null, '', location.pathname);
  }
  /** The survey asked for in the link, once this person's classes are loaded. */
  openWanted(data, into) {
    const id = this.wantSurvey, m = id && (data.my || []).find((x) => x.id === id); if (!id) return;
    this.wantSurvey = '';
    const o = !m ? { view: 'my', modal: { title: 'This class is not in your list', body: 'You are signed in as ' + (into.me || '') + '. Use the account that got the email, or ask HRT.' } } : { view: 'my', tab: num(data.today) > num(m.end) ? (m.passed ? 'Completed' : 'Not completed') : 'Ongoing', survey: m.survey || num(data.today) <= num(m.end) ? null : id, answers: {}, tried: false };
    Object.assign(into, o); return o;
  }
  /** After signing in: same page, now with this person's own data. */
  signedIn(email) {
    const b = this.state.view === 'signin' ? this.state.signBack || { view: 'home' } : {};
    this.setState({ me: email, loading: true, ...b });
    this.load();
  }
  load() {
    return call('getLearnerData').then((data) => {
      const t = data.teacher || {}, s = this.state;
      this.setState({ data, loading: false, fullName: s.fullName || t.name || '', code: s.code || t.code || '', campus: s.campus || t.campus || '', phone: s.phone || t.phone || '', ...(this.openWanted(data, { me: s.me }) || {}) });
    }).catch((e) => { this.setState({ loading: false }); this.tell('Something went wrong', e.message); });
  }
  tell(title, body, more) { this.setState({ modal: { title, body, ...more } }); }
  /** One server call at a time; the button that started it shows it is working. */
  work(key, fn, args, done) {
    if (this.state.busy) return;
    this.setState({ busy: key });
    call(fn, ...args).then((r) => { this.setState({ busy: '' }); done(r); }, (e) => { this.setState({ busy: '' }); this.tell('This did not work', e.message); });
  }
  outline(c) { const d = this.state.data; return lines(c, d.topics[c.level] || [], d.holidays); }
  look(c) {
    const n = c.reg, left = c.max - n, full = left <= 0, few = !full && left <= 3;
    return {
      full, badge: full ? 'Full' : few ? 'Almost full' : 'Open', badgeBg: full ? '#ffe1e6' : few ? '#fff1e0' : '#e3f7ef', badgeFg: full ? '#b00020' : few ? '#8a4600' : '#005448',
      bar: full ? '#F6042E' : few ? '#F68B1F' : '#008385', pct: Math.min(Math.round((n / c.max) * 100), 100) + '%', seats: n + '/' + c.max,
      name: c.khoa + ' — ' + c.grp, day: c.days, time: c.time, dates: c.start + ' – ' + c.end, deadline: txt(num(c.start) - 1), lines: this.outline(c),
    };
  }
  thanks(m, cert, mailed) {
    if (!cert) return { title: 'Thank you for your feedback', body: 'Your answers help us make the next classes better. We will email you when registration opens again.' };
    return { title: 'Your certificate is ready', body: 'Thank you for your feedback, and congratulations on finishing the Vietnamese class Level ' + m.level + '!' + (mailed ? ' We also sent a copy to ' + this.state.me + '.' : ' You can download it here or in My Classes any time.'), cert, file: 'Certificate - ' + (m.name || this.state.fullName) + ' - ' + m.id + '.pdf' };
  }
  myRows(now) {
    const s = this.state;
    return (s.data.my || []).filter((m) => (!s.year || m.start.slice(-4) === s.year) && (!s.level || m.level === s.level)).map((m) => {
      const ended = now > num(m.end), before = now < num(m.start), attended = m.p + m.l, required = needOf(m.total), reached = m.total > 0 && attended >= required, approved = ended && !!m.approved && !reached;
      const status = before ? 'Not started' : !ended ? 'Ongoing' : reached || approved ? 'Completed' : 'Not completed';
      const done = !!m.survey, tone = { 'Not started': ['#fff1e0', '#8a4600'], Ongoing: ['#e3f7ef', '#005448'], Completed: ['#e3f7ef', '#005448'], 'Not completed': ['#ffe1e6', '#b00020'] }[status];
      return {
        status, badge: m.dropped && !ended ? 'Dropped out' : status === 'Not started' ? 'Upcoming' : status, badgeBg: tone[0], badgeFg: tone[1], live: !ended && !m.dropped,
        name: m.khoa + ' — ' + m.grp, day: m.days, time: m.time, dates: m.start + ' – ' + m.end, lines: this.outline(m),
        showAtt: !before, att: m.total ? attended + '/' + m.total + ' (' + Math.round((attended / m.total) * 100) + '%) — P ' + m.p + ' / L ' + m.l : 'No attendance recorded yet', attended, required, total: m.total, approved,
        ask: ended && !done, askText: status === 'Completed' ? 'Your course has ended. Complete the end-of-course survey and get your certificate right away.' : 'Your course has ended. Everyone in the class can do the survey, and your answers help us make the next classes better.',
        done: ended && done, doneText: status !== 'Completed' ? 'Survey submitted, thank you!' : m.cert ? 'Survey submitted, thank you! Your certificate is ready.' : 'Survey submitted, thank you! You can get your certificate now.',
        failed: status === 'Not completed', cert: status === 'Completed' && done ? m.cert : '', canMake: status === 'Completed' && done && !m.cert,
        make: () => this.work('cert', 'generateCertificate', [m.id], (r) => { this.patch(m.id, { cert: r.url }); this.setState({ modal: this.thanks(m, r.url, r.mailed) }); }),
        openSurvey: () => this.setState({ survey: m.id, answers: {}, tried: false }),
      };
    });
  }
  patch(id, o) { const d = this.state.data; this.setState({ data: { ...d, my: d.my.map((m) => (m.id === id ? { ...m, ...o } : m)) } }); }
  surveyVals() {
    const s = this.state, Q = s.data.survey || [], scaleQ = Q.filter((q) => q.type === 'likert'), openQ = Q.filter((q) => q.type !== 'likert'), total = Q.length, has = (n) => String(s.answers[n] || '').trim() !== '';
    const put = (n, v) => () => this.setState({ answers: { ...this.state.answers, [n]: v } });
    const miss = (n) => s.tried && !has(n), cells = (n, list) => list.map((label) => ({ label, on: s.answers[n] === label, set: put(n, label) }));
    const left = Array.from({ length: total }, (_, i) => i + 1).filter((n) => !has(n)), course = (s.data.my || []).find((c) => c.id === s.survey);
    return {
      surveyOpen: !!course, surveyBox: this.surveyBox, surveyFor: course ? course.khoa + ' — ' + course.grp + '.' : '',
      surveyCount: total - left.length + ' / ' + total + ' answered', surveyPct: Math.round(((total - left.length) / (total || 1)) * 100) + '%',
      surveyMsg: s.tried && left.length ? 'All questions are required — ' + left.length + ' still unanswered (first one: question ' + left[0] + ').' : '',
      scale: scaleQ.map((q, i) => ({ n: i + 1, name: 'q' + (i + 1), text: q.text, bg: miss(i + 1) ? '#ffe9ed' : i % 2 ? '#fafbff' : '#ffffff', cells: cells(i + 1, ['Strongly agree', 'Agree', 'Neutral', 'Disagree', 'Strongly disagree']) })),
      open: openQ.map((q, i) => { const n = scaleQ.length + i + 1; return { n, name: 'q' + n, text: q.text, isText: q.type !== 'choice', isChoice: q.type === 'choice', rows: q.type === 'longtext' ? 3 : 1, value: s.answers[n] || '', bg: miss(n) ? '#ffe9ed' : '#ffffff', line: miss(n) ? '#F6042E' : '#e3e6ee', cells: cells(n, q.options || []), set: (e) => put(n, e.target.value)() }; }),
      closeSurvey: () => { if (!s.busy) this.setState({ survey: null, tried: false }); }, submitText: s.busy === 'survey' ? 'Submitting…' : 'Submit',
      submitSurvey: () => {
        if (left.length) {
          this.setState({ tried: true });
          const box = this.surveyBox.current, row = box && box.querySelector('[data-q="' + left[0] + '"]');
          if (row) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - 60;
          return;
        }
        // the Sheet keeps the answers in the order of the questions the server sent
        const pos = [...scaleQ, ...openQ], answers = Q.map((q) => String(s.answers[pos.indexOf(q) + 1]).trim());
        this.work('survey', 'submitSurvey', [course.id, answers], (r) => { this.patch(course.id, { survey: true, cert: r.certUrl || '' }); this.setState({ survey: null, tried: false, modal: this.thanks(course, r.certUrl, r.mailed) }); });
      },
    };
  }
  whyVals() {
    const w = this.state.why, put = (o) => this.setState({ why: { ...this.state.why, ...o } });
    if (!w) return { isWhy: false };
    return {
      isWhy: this.state.view === 'why', whyAsk: !w.done, whyDone: w.done, whyMore: w.more, setWhyMore: (e) => put({ more: e.target.value }),
      whyList: WHY.map((t, i) => ({ t, on: w.n === i + 1, line: w.n === i + 1 ? '#1A31B7' : '#c9cedb', bg: w.n === i + 1 ? '#eef0fb' : '#ffffff', pick: () => put({ n: i + 1 }) })),
      whySend: () => (w.n ? this.work('why', 'answerWhy', [w.token, w.n, w.more], () => put({ done: true })) : this.tell('Choose one answer', 'Pick the reason that fits you best, then press Send.')),
      whyText: this.state.busy === 'why' ? 'Sending…' : 'Send my answer',
    };
  }
  renderVals() {
    const s = this.state, D = s.data, now = num(D.today), ok = !!s.me;
    const go = (v, more) => () => { if (v === 'my' && !ok) return this.setState({ view: 'signin', survey: null, signBack: { view: 'my', tab: 'Ongoing' } }); this.setState({ view: v, survey: null, ...more }); window.scrollTo(0, 0); };
    const goHome = go('home'), goList = go('list'), goMy = go('my', { tab: 'Ongoing' }), field = (k) => (e) => this.setState({ [k]: e.target.value });
    const goSignin = () => this.setState({ view: 'signin', survey: null, signBack: s.view === 'signin' ? s.signBack : { view: s.view, detail: s.detail } });
    const active = D.classes.find((c) => c.id === D.mine) || null, begun = !!active && now >= num(active.start);
    const cols = [];
    D.classes.filter((c) => now < num(c.start)).forEach((c) => {
      let col = cols.find((x) => x.khoa === c.khoa);
      if (!col) { col = { khoa: c.khoa, days: [], cards: [], color: ['#1A31B7', '#008385'][cols.length % 2] }; cols.push(col); }
      if (!col.days.includes(c.days)) col.days.push(c.days);
      const v = this.look(c), mine = !!active && active.id === c.id;
      col.cards.push({ ...v, full: v.full && !mine, when: c.days + '  ·  ' + c.time, canOpen: !v.full || mine, open: () => { this.setState({ view: 'detail', detail: c.id }); window.scrollTo(0, 0); } });
    });
    cols.forEach((col) => { col.title = col.khoa + ' (' + col.days.join(' / ') + ')'; });
    const dc = D.classes.find((c) => c.id === s.detail), dv = dc ? this.look(dc) : {}, closed = !dc || now >= num(dc.start), isMine = !closed && !!active && active.id === dc.id, stop = !!dv.full || s.busy === 'reg' || s.loading;
    const rows = ok ? this.myRows(now) : [], names = [['Not started', 'Upcoming courses'], ['Ongoing', 'Ongoing courses'], ['Completed', 'Completed courses'], ['Not completed', 'Not completed courses']];
    const cards = rows.filter((r) => r.status === s.tab), section = s.view === 'detail' ? 'list' : s.view, m = s.modal, my = D.my || [];
    return {
      nav: [['home', 'Home', goHome], ['list', 'Class Registration', goList], ['my', 'My Classes', goMy]].map((n) => { const on = section === n[0]; return { label: n[1], go: n[2], current: on ? 'page' : 'false', bg: on ? '#eef0fb' : 'transparent', fg: on ? '#1A31B7' : '#434a59' }; }),
      me: s.me, who: ok ? s.me : 'Not signed in', hasUser: ok, noUser: !ok, goSignin, signOut, google: h(GoogleBox, { done: (e) => this.signedIn(e), key: 'g' + s.me }),
      isSignin: s.view === 'signin', signBack: () => this.setState(!ok && s.signBack && s.signBack.view === 'my' ? { view: 'home' } : s.signBack || { view: 'home' }),
      signTitle: ok ? 'Switch account' : s.signBack && s.signBack.view === 'my' ? 'Sign in to see My Classes' : 'Sign in',
      signText: ok ? 'You are signed in as ' + s.me + '. Choose another account below.' : s.signBack && s.signBack.view === 'my' ? 'Your courses, attendance, survey and certificate are only shown to you.' : 'You only need this to register and to see your own classes.',
      isHome: s.view === 'home', isList: s.view === 'list', isDetail: s.view === 'detail', isMy: s.view === 'my', goHome, goList, goMy, homeNote: ok ? 'Signed in as ' + s.me : 'Anyone can look around. Sign in only when you want to register.',
      cols, waiting: false, listEmpty: !cols.length, emptyNote: D.classes.length ? '(' + D.classes.length + (D.classes.length === 1 ? ' class' : ' classes') + ' found — registration is closed because they have already started.)' : 'New classes will show here when they open.',
      hasBanner: !!active, bannerText: active ? active.khoa + ' — ' + active.grp + ' · ' + active.days + ' ' + active.time : '', bannerBtn: begun ? 'See My Classes' : 'View / cancel registration', myClassId: active ? active.id : '',
      openMine: () => (begun ? goMy() : this.setState({ view: 'detail', detail: active.id })),
      d: { ...dv, name: dc ? dv.name : 'This class is not open any more', deadline: dv.deadline || 'the day before it starts', closed, open: !closed, isMine, warn: !closed && !!active && !isMine, form: ok && !closed && !isMine, guest: !ok && !closed && !dv.full, stop, btnText: s.busy === 'reg' ? 'Registering…' : s.loading ? 'Loading your details…' : dv.full ? 'Full' : 'Register', btnBg: dv.full ? '#e3e6ee' : '#1A31B7', btnFg: dv.full ? '#5b6270' : '#ffffff' },
      busy: !!s.busy, cancelText: s.busy === 'cancel' ? 'Cancelling…' : 'Cancel registration', makeText: s.busy === 'cert' ? 'Making your certificate…' : 'Get my certificate',
      fullName: s.fullName, code: s.code, campus: s.campus, phone: s.phone, setFullName: field('fullName'), setCode: field('code'), setCampus: field('campus'), setPhone: field('phone'), campuses: D.campuses || [],
      doRegister: () => {
        const miss = [['fullName', 'Full name'], ['code', 'Teacher code'], ['campus', 'Campus'], ['phone', 'Phone number']].filter((f) => !String(s[f[0]]).trim()).map((f) => f[1]);
        if (miss.length) return this.tell('Missing information', 'Please fill in: ' + miss.join(', ') + '.');
        if (active) return this.tell('Cannot register', 'You are already registered for class "' + active.id + '". Each teacher can only join 1 class — please cancel your current registration first if you want to switch.');
        this.work('reg', 'registerForClass', [{ classId: dc.id, name: s.fullName, code: s.code, campus: s.campus, phone: s.phone }], () => { this.setSeats(dc.id, 1, dc.id); this.tell('Registration successful!', 'You have been enrolled in this class.'); this.load(); });
      },
      cancelReg: () => this.work('cancel', 'cancelRegistration', [], () => { this.setSeats(dc.id, -1, ''); this.tell('Registration cancelled', 'Your registration for class "' + dc.id + '" has been cancelled.'); this.load(); }),
      year: s.year, level: s.level, setYear: field('year'), setLevel: field('level'), years: yearsOf(my), levels: levelsOf(my), myError: D.myError || '',
      tabs: names.map((t) => ({ label: t[1] + ' (' + rows.filter((r) => r.status === t[0]).length + ')', on: s.tab === t[0], line: s.tab === t[0] ? '#1A31B7' : 'transparent', fg: s.tab === t[0] ? '#1A31B7' : '#5b6270', pick: () => this.setState({ tab: t[0] }) })),
      myCards: s.loading ? [] : cards, myEmpty: s.loading || (!cards.length && !D.myError), myEmptyText: s.loading ? 'Loading your classes…' : 'No ' + names.find((t) => t[0] === s.tab)[1].toLowerCase() + ' to show.',
      ...this.surveyVals(), ...this.whyVals(),
      modalCert: (m && m.cert) || '', modalFile: (m && m.file) || '', okBg: m && m.cert ? '#ffffff' : '#1A31B7', okFg: m && m.cert ? '#434a59' : '#ffffff', okLine: m && m.cert ? '#c9cedb' : '#1A31B7', modalOpen: !!m, modalTitle: m ? m.title : '', modalBody: m ? m.body : '', modalOkText: 'Close', modalOk: () => this.setState({ modal: null }),
    };
  }
  setSeats(id, n, mine) { const d = this.state.data; this.setState({ data: { ...d, mine, classes: d.classes.map((c) => (c.id === id ? { ...c, reg: Math.max(0, c.reg + n) } : c)) } }); }
}
start(Learner, 'getLearnerData', 'Learner page', true);
