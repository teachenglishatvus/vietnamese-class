// The emails Admin sends, as HTML that Outlook and Gmail both draw the same way. %TEAMS%, %SURVEY% and %WHY1% are filled in on the server.
const esc = (t) => String(t === null || t === undefined ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const p = (t, more) => '<p style="margin:0 0 12px' + (more ? ';' + more : '') + '">' + t + '</p>', ps = (list) => list.map((x) => p(esc(x.t))).join('');
const wrap = (body, who) => '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#231F20;max-width:640px">' + body + p('Thanks and best regards,') + p('<strong>' + esc(who.sign) + '</strong><br>Human Resources Teachers Department (HRT Dept)<br>VUS - The English Center') + '</div>';
const button = (href, t) => '<p style="margin:4px 0 16px"><a href="' + href + '" style="display:inline-block;padding:13px 22px;background:#1A31B7;color:#ffffff;border-radius:9px;font-weight:bold;text-decoration:none">' + esc(t) + '</a></p>';
const table = (rows) => '<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 16px;font-size:14px">' + rows.map((r) => '<tr><td style="padding:6px 16px 6px 0;border-bottom:1px solid #e3e6ee;white-space:nowrap;color:#5b6270;vertical-align:top">' + r[0] + '</td><td style="padding:6px 0;border-bottom:1px solid #e3e6ee">' + r[1] + '</td></tr>').join('') + '</table>';

export const WHY = ['The class time did not fit my teaching schedule.', 'The lessons were too fast or too hard.', 'The lessons were not what I needed.', 'I was busy, unwell or away.', 'Another reason'];

export function classHtml(x, note, meet, who) {
  const link = meet ? '<a href="%TEAMS%" style="color:#1A31B7;font-weight:bold">Join on Microsoft Teams</a>' : 'We will send it before the first session.';
  return wrap(p(esc(x.hello)) + (note ? p(esc(note)) : '') + ps(x.before)
    + (x.table ? table(x.facts.map((f) => [esc(f.k), '<strong>' + esc(f.v) + '</strong>']).concat([['Teams link', link]])) + p('<strong>' + esc(x.title2) + '</strong>') + table(x.rows.map((r) => [esc(r.date), '<span style="color:' + r.fg + '">' + esc(r.text) + '</span>'])) : '')
    + (x.hasNotes ? (x.notesTitle ? p('<strong>' + esc(x.notesTitle) + '</strong>') : '') + '<ul style="margin:0 0 12px;padding-left:22px">' + x.notes.map((n) => '<li>' + esc(n.t) + '</li>').join('') + '</ul>' : '')
    + (x.hello === 'Dear Teacher,' ? button('%TEACHER%', 'Open the Teacher view') : '') + ps(x.after), who);
}
export function remindHtml(x, who) {
  return wrap(p(esc(x.hello)) + ps(x.lead) + '<div style="margin:0 0 16px;padding:14px 16px;background:#eef0fb;border-radius:9px"><strong>' + esc(x.atText) + '</strong><br>' + esc(x.goal) + '</div>'
    + (x.gaps.length ? p('<strong>' + esc(x.gapsTitle) + '</strong>') + table(x.gaps.map((g) => [esc(g.d), esc(g.t)])) : '')
    + (x.hasNext ? p('<strong>Your next class: ' + esc(x.nextText) + '</strong><br>“' + esc(x.topic) + '”<br><a href="%TEAMS%" style="color:#1A31B7;font-weight:bold">Join on Microsoft Teams</a>') : '')
    + p('If it is hard for you to join, please reply with the number that fits you:') + '<ol style="margin:0 0 12px;padding-left:24px">' + x.options.map((o) => '<li>' + esc(o.t) + '</li>').join('') + '</ol>'
    + p('Your answer helps us support you and plan the next classes. We look forward to seeing you.'), who);
}
export function endHtml(x, why, who) {
  return wrap(p(esc(x.hello)) + ps(x.lead)
    + (x.hasSteps ? '<div style="margin:0 0 16px;padding:14px 16px;background:#eef0fb;border-radius:9px"><strong>' + esc(x.boxTitle) + '</strong><ol style="margin:8px 0 0;padding-left:22px">' + x.steps.map((o) => '<li>' + esc(o.t) + '</li>').join('') + '</ol></div>' : '')
    + (x.hasBtn ? button('%SURVEY%', x.btn) : '')
    + (x.hasWhy ? p('<strong>' + esc(x.boxTitle) + '</strong> Click the answer that fits you best:') + why.map((t, i) => '<p style="margin:0 0 8px"><a href="%WHY' + (i + 1) + '%" style="display:block;padding:11px 16px;border:1px solid #8fa0f5;border-radius:9px;color:#1A31B7;font-weight:bold;text-decoration:none">' + esc(t) + '</a></p>').join('') + '<div style="height:8px"></div>' : '')
    + ps(x.after), who);
}
