/* Vietnamese classes: Google sign-in on GitHub Pages, page and data from Google Apps Script.
   Same idea as the Little Things That Count Admin loader. Differences:
   - no page data is ever written to this repo or kept in the browser, because it holds names, phone numbers and meeting links;
   - one repo serves Learner, Teacher and Admin. <body data-page="…"> says which one this is;
   - Learner opens for everyone. Signing in happens inside that page, only to register or to see My Classes. */
(function () {
  var C = window.VNCLASS, PAGE = document.body.getAttribute('data-page'), API = C.api;
  var NAME = { learner: 'Vietnamese classes', teacher: 'Teacher page', admin: 'Admin page' }[PAGE];
  var GUEST = PAGE === 'learner';   // the server decides what a guest may read: GH.pages in GhLogin.gs
  var KEY = 'vnclass_auth';   // the three pages share one sign-in
  var $ = function (id) { return document.getElementById(id); };

  function store(fn) { try { return fn(window.localStorage); } catch (e) { return null; } }
  var memory = null;   // private tabs can block storage: the sign-in then lasts until the tab is closed or reloaded
  function saved() { var t = memory || store(function (ls) { return JSON.parse(ls.getItem(KEY) || 'null'); }); return t && t.exp > Date.now() ? t : null; }
  function save(t) { memory = t; store(function (ls) { if (t) ls.setItem(KEY, JSON.stringify(t)); else ls.removeItem(KEY); }); }

  function post(body, ms) {
    var ctl = window.AbortController ? new AbortController() : null;
    var stop = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 60000);
    body.page = PAGE;
    // text/plain keeps this a simple request: Apps Script cannot answer a CORS preflight
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.json(); })
      .then(function (d) { clearTimeout(stop); return d; }, function (e) { clearTimeout(stop); throw e; });
  }

  function view(o) {
    $('title').textContent = o.title || NAME;
    $('text').innerHTML = ''; (o.text || []).forEach(function (part) { var n = part.b ? document.createElement('strong') : document.createTextNode(part.b || part); if (part.b) { n.textContent = part.b; if (part.b.charAt(0) === '@') n.className = 'nowrap'; } $('text').appendChild(n); });
    $('spin').hidden = !o.busy; $('gbtn').hidden = !o.google; $('retry').hidden = !o.retry; $('note').textContent = o.note || ''; $('note').hidden = !o.note;
  }
  function failed(e) {
    var why = e && e.name === 'AbortError' ? 'The page took too long to answer.' : 'The page could not be loaded.';
    view({ title: 'Something went wrong', text: [why + ' Check your connection, then try again.'], retry: true, note: 'Still not working? Ask ' + C.help + '.' + (e && e.message ? ' (' + String(e.message).slice(0, 120) + ')' : '') });
  }

  // Google does not allow sign-in inside the browsers built into Zalo, Facebook, Messenger and Instagram
  var inApp = /Zalo|FBAN|FBAV|Instagram|Messenger/i.test(navigator.userAgent);
  var gsi = null;
  function loadGoogle() {
    return gsi || (gsi = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = ok; s.onerror = function () { gsi = null; no(new Error('Google sign-in did not load')); };
      document.head.appendChild(s);
    }));
  }
  var IN_APP = 'Google sign-in does not work inside this app. Tap the menu (⋯), then choose to open in Chrome or Safari.';
  function googleButton(box, got) {
    return loadGoogle().then(function () {
      google.accounts.id.initialize({ client_id: C.clientId, callback: got, auto_select: false });
      google.accounts.id.disableAutoSelect();
      box.innerHTML = '';
      google.accounts.id.renderButton(box, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', logo_alignment: 'left', locale: 'en' });
    });
  }
  /* Answers { email } when signed in, or { email, wrong: true } for an account outside VUS */
  function signIn(c) {
    return post({ fn: 'signIn', args: [c && c.credential] }).then(function (d) {
      if (!d || !d.ok) throw new Error(d && d.error);
      if (!d.r.wrong) save({ token: d.r.token, exp: d.r.exp, email: d.r.email });
      return d.r;
    });
  }
  function askSignIn(o) {
    o = o || {};
    if (inApp) return view({ title: 'Open this page in your browser', text: [IN_APP] });
    var title = o.title || 'Please sign in with your VUS account';
    var text = o.text || ['Choose your ', { b: '@vus.edu.vn' }, ' or ', { b: '@vus-etsc.edu.vn' }, ' account.'];
    view({ title: title, text: text, busy: true });
    googleButton($('gbtn'), gotGoogle).then(function () {
      view({ title: title, text: text, google: true, note: o.note });
    }).catch(failed);
  }
  function gotGoogle(c) {
    view({ title: 'Checking your account', text: ['This takes a few seconds.'], busy: true });
    signIn(c).then(function (r) {
      if (r.wrong) return askSignIn({ title: 'This account cannot be used', text: ['You chose ', { b: r.email }, ', which is not a VUS account. Choose your ', { b: '@vus.edu.vn' }, ' or ', { b: '@vus-etsc.edu.vn' }, ' account.'] });
      open();
    }).catch(failed);
  }

  function open() {
    var me = saved();
    if (!me && !GUEST) return askSignIn();
    view({ text: ['Loading, please wait…'], busy: true });
    var slow = setTimeout(function () { view({ text: ['Still loading. Google can take a few more seconds.'], busy: true }); }, 6000);
    post({ fn: 'open', auth: me ? me.token : '' }).then(function (d) {
      clearTimeout(slow);
      if (d && d.error === 'reauth') { save(null); return GUEST && me ? open() : askSignIn(); }
      if (!d || !d.ok) throw new Error(d && d.error);
      if (d.r.denied) { save(null); return askSignIn({ title: 'You cannot open this page', text: [{ b: d.r.email }, ' is not on the list for the ' + NAME + '.'], note: 'Need access? Ask ' + C.help + '. You can also choose another account.' }); }
      show(d.r.html, me);
    }).catch(function (e) { clearTimeout(slow); failed(e); });
  }

  /* The page was written for script.google.com, where google.script.run exists. Here the same calls go through fetch,
     so the page code does not change. */
  function show(html, me) {
    var auth = me ? me.token : '';
    function signOut() { save(null); location.replace(location.pathname); }
    function runner(h) {
      return new Proxy({}, { get: function (_, name) {
        if (name === 'withSuccessHandler') return function (f) { return runner({ ok: f, no: h.no, obj: h.obj }); };
        if (name === 'withFailureHandler') return function (f) { return runner({ ok: h.ok, no: f, obj: h.obj }); };
        if (name === 'withUserObject') return function (o) { return runner({ ok: h.ok, no: h.no, obj: o }); };
        return function () {
          var args = [].slice.call(arguments);
          var fail = function (e) { if (h.no) h.no(e, h.obj); else console.error(name + ': ' + e.message); };
          if (args.some(function (a) { return a && a.nodeType === 1; })) return fail(new Error('This form cannot be sent from the GitHub link yet. Please tell ' + C.help + '.'));
          post({ fn: String(name), args: args, auth: auth }, 330000).then(function (d) {
            if (d && d.error === 'reauth') return signOut();
            if (!d || !d.ok) return fail(new Error((d && d.error) || 'No answer from the server'));
            if (h.ok) h.ok(d.r === undefined ? null : d.r, h.obj);
          }, function (e) { fail(new Error(e.name === 'AbortError' ? 'The server took too long to answer' : 'No connection to the server')); });
        };
      } });
    }
    window.google = window.google || {};
    google.script = {
      run: runner({}),
      host: { close: function () {}, setHeight: function () {}, setWidth: function () {} }
    };
    // "Switch" and "Sign out" on the page open Google's account chooser. Here they sign out of this page only.
    var chooser = /^https:\/\/accounts\.google\.com\/(AccountChooser|Logout|SignOutOptions|signout)/i, realOpen = window.open;
    window.open = function (u) { if (chooser.test(String(u))) { signOut(); return null; } return realOpen.apply(window, arguments); };
    // The Learner page calls this to draw the Google button in its own box. The visitor stays on the class they were reading.
    window.VNCLASS_LOGIN = function (box, msg, done) {
      var say = function (t) { msg.textContent = t || ''; msg.hidden = !t; };
      if (inApp) { box.hidden = true; return say(IN_APP); }
      googleButton(box, function (c) {
        box.hidden = true; say('Checking your account…');
        signIn(c).then(function (r) {
          if (r.wrong) { box.hidden = false; return say(r.email + ' is not a VUS account. Please choose another account.'); }
          auth = saved().token;
          done(r.email);
        }).catch(function () { box.hidden = false; say('Sign-in did not finish. Check your connection, then try again.'); });
      }).catch(function () { say('The Google button could not load. Check your connection, then reload this page.'); });
    };
    gsi = null;   // document.open() below drops the listeners of a Google script loaded before it
    var write = function () { document.open(); document.write(html); document.close(); };
    // written before the loader has finished loading, the page would land under the loading screen instead of replacing it
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', write); else write();
  }

  $('retry').onclick = open;
  if (/PASTE_/.test(API + C.clientId)) return view({ title: 'Not ready yet', text: ['Fill in config.js first: the /exec link and the Client ID.'] });
  if (/[?&]signout=1/.test(location.search)) { save(null); history.replaceState(null, '', location.pathname); }
  open();
})();
