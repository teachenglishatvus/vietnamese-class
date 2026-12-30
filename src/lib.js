// Shared by the three pages: sign-in, calls to Apps Script, small helpers. No personal data lives in this repo.
import { Component, h, render } from 'preact';

const C = window.VNCLASS, PAGE = document.body.getAttribute('data-page'), KEY = 'vnclass_auth';
export const ROOT = PAGE === 'learner' ? '' : '../';
export const HELP = C.help;
export const DOMAINS = ['@vus.edu.vn', '@vus-etsc.edu.vn'];

// ---- sign-in kept on this device for 30 days, shared by the three pages ----
const store = (f) => { try { return f(window.localStorage); } catch (e) { return null; } };
let memory = null; // private tabs can block storage: the sign-in then lasts until the tab is closed
export function saved() { const t = memory || store((ls) => JSON.parse(ls.getItem(KEY) || 'null')); return t && t.exp > Date.now() ? t : null; }
export function save(t) { memory = t; store((ls) => (t ? ls.setItem(KEY, JSON.stringify(t)) : ls.removeItem(KEY))); }
export function signOut() { save(null); location.replace(location.pathname); }

// ---- server ----
export function post(body, ms) {
  const ctl = window.AbortController ? new AbortController() : null, stop = setTimeout(() => ctl && ctl.abort(), ms || 60000);
  // text/plain keeps this a simple request: Apps Script cannot answer a CORS preflight
  return fetch(C.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ page: PAGE, ...body }), signal: ctl ? ctl.signal : undefined })
    .then((r) => r.json()).then((d) => { clearTimeout(stop); return d; }, (e) => { clearTimeout(stop); throw e; });
}
/** Resolves with the function's answer. An answer { ok: false, message } becomes an error, so callers handle one kind of failure. */
export function call(fn, ...args) {
  const me = saved();
  return post({ fn, args, auth: me ? me.token : '' }, 330000).then((d) => {
    if (d && d.error === 'reauth') { if (me) signOut(); throw new Error('Please sign in again.'); }
    if (!d || !d.ok) throw new Error((d && d.error) || 'No answer from the server');
    if (d.r && d.r.denied) throw new Error('This account is not an admin any more.');
    if (d.r && d.r.ok === false) throw new Error(d.r.message || 'This could not be saved.');
    return d.r;
  }, (e) => { throw new Error(e.name === 'AbortError' ? 'The server took too long to answer. Reload the page to see what was saved.' : 'No connection to the server. Check your internet, then try again.'); });
}

// ---- Google button ----
// Google does not allow sign-in inside the browsers built into Zalo, Facebook, Messenger and Instagram
const inApp = /Zalo|FBAN|FBAV|Instagram|Messenger/i.test(navigator.userAgent);
let gsi = null, onGoogle = null;
function loadGoogle() {
  return gsi || (gsi = new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => { google.accounts.id.initialize({ client_id: C.clientId, callback: (c) => onGoogle && onGoogle(c), auto_select: false }); google.accounts.id.disableAutoSelect(); ok(); };
    s.onerror = () => { gsi = null; no(new Error('Google sign-in did not load')); };
    document.head.appendChild(s);
  }));
}
/** The Google button with its own messages. done(email) runs after the account is accepted. */
export class GoogleBox extends Component {
  state = { msg: '', busy: false };
  componentDidMount() {
    if (inApp) return this.setState({ msg: 'Google sign-in does not work inside this app. Tap the menu (⋯), then choose to open in Chrome or Safari.', busy: true });
    loadGoogle().then(() => { if (!this.box) return; onGoogle = (c) => this.got(c); google.accounts.id.renderButton(this.box, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', logo_alignment: 'left', locale: 'en' }); })
      .catch(() => this.setState({ msg: 'The Google button could not load. Check your connection, then reload this page.' }));
  }
  got(c) {
    this.setState({ busy: true, msg: 'Checking your account…' });
    post({ fn: 'signIn', args: [c && c.credential] }).then((d) => {
      if (!d || !d.ok) throw new Error();
      if (d.r.wrong) return this.setState({ busy: false, msg: d.r.email + ' is not a VUS account. Please choose another account.' });
      save({ token: d.r.token, exp: d.r.exp, email: d.r.email }); this.props.done(d.r.email);
    }).catch(() => this.setState({ busy: false, msg: 'Sign-in did not finish. Check your connection, then try again.' }));
  }
  shouldComponentUpdate(_, s) { return s !== this.state; }
  render(p, s) {
    return h('div', { style: 'display:flex;flex-direction:column;gap:10px' },
      h('div', { class: 'gbox', style: s.busy ? 'display:none' : '', ref: (e) => { this.box = e; } }),
      s.msg ? h('p', { role: 'status', style: 'margin:0;background:#e8ebfb;border-radius:8px;padding:11px 14px;color:#12227f;overflow-wrap:anywhere' }, s.msg) : null);
  }
}

// ---- dates: the screens count days, the server sends dd/MM/yyyy ----
export const num = (t) => { const p = String(t).split('/').map(Number); return Date.UTC(p[2], p[1] - 1, p[0]) / 864e5; };
export const txt = (n) => { const d = new Date(n * 864e5); return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + d.getUTCFullYear(); };
export const dow = (n) => (((n + 4) % 7) + 7) % 7;
export const needOf = (total) => Math.ceil((total * 4) / 5);
export const came = (x) => x === 'P' || x === 'L' || Number(String(x).replace(',', '.')) > 0;
/** Every class day in order: a numbered session, a holiday, or a teacher day off. Days off push the lessons back. */
export function plan(c, lessons, holidays, off) {
  const skip = off || c.off || [], out = []; let no = 0;
  if (!c.dow || !c.dow.length || !c.start) return out;
  for (let n = num(c.start), i = 0; no < lessons.length && i < 700; n += 1, i += 1) {
    if (!c.dow.includes(dow(n))) continue;
    const d = txt(n);
    if (holidays.includes(d)) out.push({ n, holiday: true }); else if (skip.includes(d)) out.push({ n, off: true }); else { no += 1; out.push({ n, no }); }
  }
  return out;
}
export const lines = (c, lessons, holidays) => { const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']; return plan(c, lessons, holidays).map((x) => ({ date: names[dow(x.n)] + ' ' + txt(x.n).slice(0, 5), text: x.holiday ? 'Holiday, no class' : x.off ? 'Teacher off, no class' : lessons[x.no - 1], fg: x.no ? '#231F20' : '#5b6270' })); };
export const yearsOf = (list) => [...new Set(list.map((c) => c.start.slice(-4)))].sort().reverse().map((y) => ({ v: y, t: y }));
export const levelsOf = (list) => [...new Set(list.map((c) => c.level))].sort().map((l) => ({ v: l, t: 'Level ' + l }));

// ---- page frame ----
/** Same contract as the canvas components: renderVals() gives the values, view() draws them. */
export class Screen extends Component {
  /** The canvas logic reads this.state right after changing it, so the change is there at once, not after the next draw. */
  setState(o, done) { const n = typeof o === 'function' ? o(this.state) : o; this.state = { ...this.state, ...n }; super.setState(n, done); }
  render() { const v = { ...this.renderVals(), logo: ROOT + 'logo.png?v=2' }; return this.view(DEBUG ? window.__chk(v) : v); }
}
const LOGO = () => h('header', null, h('img', { src: ROOT + 'logo.png?v=2', alt: 'VUS - The English Center' }));
const Card = (p) => h('div', { id: 'boot' }, h(LOGO), h('main', { style: 'max-width:560px;margin:0 auto;padding:56px 24px 64px;box-sizing:border-box' },
  h('section', { style: 'background:#fff;border:1px solid #e3e6ee;border-radius:14px;padding:32px;display:flex;flex-direction:column;gap:14px;font-size:15px;line-height:1.45' }, h('h1', { style: 'margin:0;font-weight:900;font-size:28px;line-height:1.15;color:#1A31B7' }, p.title), p.children)));
const P = (p) => h('p', { style: 'margin:0;color:#434a59;overflow-wrap:anywhere' }, p.children);
const Wait = (p) => h('div', { id: 'boot' }, h(LOGO), h('div', { class: 'wait', role: 'status' }, p.text, h('div', { class: 'spin', 'aria-hidden': 'true' })));
const Btn = (p) => h('button', { type: 'button', onClick: p.go, style: 'min-height:48px;background:#1A31B7;color:#fff;border:0;border-radius:9px;font:inherit;font-weight:800;cursor:pointer' }, p.children);
const strong = (t) => h('strong', { style: 'white-space:nowrap' }, t);

/** Teacher and Admin: sign in first, then load the data, then show the app. Learner skips the first step. */
export function start(App, dataFn, name, guest) {
  const root = document.getElementById('app'); let fresh = true;
  const draw = (x) => { if (fresh) { root.textContent = ''; fresh = false; } render(x, root); };
  const gate = (title, first, note) => draw(h(Card, { title, key: title + Date.now() }, first ? h(P, null, first) : null, h(P, null, 'Use your ', strong(DOMAINS[0]), ' or ', strong(DOMAINS[1]), ' account.'), h(GoogleBox, { done: go }), note ? h('p', { style: 'margin:0;font-size:14px;color:#5b6270' }, note) : null));
  function go() {
    const me = saved();
    if (!me && !guest) return gate('Please sign in with your VUS account');
    draw(h(Wait, { text: 'Loading, please wait…' }));
    const slow = setTimeout(() => draw(h(Wait, { text: 'Still loading. Google can take a few more seconds.' })), 7000);
    post({ fn: dataFn, args: [], auth: me ? me.token : '' }).then((d) => {
      clearTimeout(slow);
      if (d && d.error === 'reauth') { save(null); return guest && me ? go() : gate('Please sign in with your VUS account'); }
      if (!d || !d.ok) throw new Error(d && d.error);
      if (d.r.denied) { save(null); return gate('You cannot open this page', d.r.email + ' is not on the list for the ' + name + '.', 'Need access? Ask ' + HELP + '. You can also choose another account.'); }
      draw(h(App, { data: d.r, me: me ? me.email : '', key: 'app' }));
    }).catch((e) => {
      clearTimeout(slow);
      if (DEBUG) console.error(e && e.stack);
      draw(h(Card, { title: 'Something went wrong' }, h(P, null, (e && e.name === 'AbortError' ? 'The page took too long to answer.' : 'The page could not be loaded.') + ' Check your connection, then try again.'), h(Btn, { go }, 'Try again'), h('p', { style: 'margin:0;font-size:14px;color:#5b6270' }, 'Still not working? Ask ' + HELP + '.' + (e && e.message ? ' (' + String(e.message).slice(0, 140) + ')' : ''))));
    });
  }
  if (/[?&]signout=1/.test(location.search)) { save(null); history.replaceState(null, '', location.pathname); }
  go();
}
