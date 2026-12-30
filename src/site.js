// Assembles the GitHub repo folder from dist. Usage: node site.js <build> <out dir> [api url]
const fs = require('fs'), path = require('path'), [, , B, OUT, API] = process.argv, up = (p) => (p === 'learner' ? '' : '../'), REPO = path.join(__dirname, '../gh/repo');
const META = {
  learner: ['Vietnamese classes for VUS teachers', `<meta name="description" content="Register for a Vietnamese class, see your sessions and get your certificate. For VUS expat teachers.">
<meta property="og:title" content="Vietnamese classes for VUS teachers">
<meta property="og:description" content="Register for a class, see your sessions and get your certificate.">
<meta property="og:type" content="website">
<meta property="og:url" content="https://teachenglishatvus.github.io/vietnamese-class/">
<meta property="og:image" content="https://teachenglishatvus.github.io/vietnamese-class/thumbnail.jpg?v=1">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">`],
  teacher: ['Teacher, Vietnamese classes', '<meta name="robots" content="noindex">'], admin: ['Admin, Vietnamese classes', '<meta name="robots" content="noindex">'],
};
const page = (p) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${META[p][0]}</title>
${META[p][1]}
<link rel="icon" type="image/png" href="${up(p)}favicon.png?v=1">
<link rel="preconnect" href="https://script.google.com">
<link rel="preload" href="${up(p)}fonts/vus-pro-Regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up(p)}${p}.css?v=${B}">
</head>
<body data-page="${p}">
<div id="app"><div id="boot"><header><img src="${up(p)}logo.png?v=2" alt="VUS - The English Center"></header><div class="wait" role="status">Loading, please wait…<div class="spin" aria-hidden="true"></div></div></div></div>
<noscript>This page needs JavaScript. Please turn it on in your browser.</noscript>
<script src="${up(p)}config.js?v=${B}"></script>
<script src="${up(p)}${p}.js?v=${B}"></script>
</body>
</html>
`;
const w = (f, d) => { fs.mkdirSync(path.dirname(path.join(OUT, f)), { recursive: true }); fs.writeFileSync(path.join(OUT, f), d); }, cp = (from, f) => w(f, fs.readFileSync(from));
fs.rmSync(OUT, { recursive: true, force: true });
for (const p of ['learner', 'teacher', 'admin']) { w((p === 'learner' ? '' : p + '/') + 'index.html', page(p)); cp(path.join(__dirname, 'dist', p + '.js'), p + '.js'); cp(path.join(__dirname, 'dist', p + '.css'), p + '.css'); }
for (const f of ['Regular', 'Medium', 'Bold', 'Black']) cp(path.join(__dirname, '../fonts/vus-pro-' + f + '.woff2'), 'fonts/vus-pro-' + f + '.woff2');
cp(path.join(__dirname, '../fonts/logo-live.png'), 'logo.png'); cp(path.join(REPO, 'favicon.png'), 'favicon.png'); cp(path.join(REPO, 'thumbnail.jpg'), 'thumbnail.jpg');
let c = fs.readFileSync(path.join(REPO, 'config.js'), 'utf8'); if (API) c = c.replace(/api: '[^']*'/, "api: '" + API + "'"); w('config.js', c);
// Someone may still have yesterday's page in the browser: this old file name now only fetches the new page.
w('login.js', "try{if(!sessionStorage.vnNew){sessionStorage.vnNew=1;fetch(location.href,{cache:'reload'}).then(function(){location.reload()})}}catch(e){location.reload()}\n");
console.log(fs.readdirSync(OUT).join(' '));
