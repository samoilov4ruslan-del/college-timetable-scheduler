const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const docs = path.join(root, "docs");
fs.mkdirSync(docs, { recursive: true });
for (const dir of ["pages", "scripts", "styles", "data"]) fs.cpSync(path.join(root, dir), path.join(docs, dir), { recursive: true });
function edit(file, transform) {
    const target = path.join(docs, file);
    fs.writeFileSync(target, transform(fs.readFileSync(target, "utf8")));
}
for (const file of ["pages/index.html", "pages/editor.html"]) {
    edit(file, html => html.replace('<script defer src="../scripts/scheduler.js">', '<script defer src="../scripts/demo-store.js"></script>\n<script defer src="../scripts/scheduler.js">'));
}
for (const file of ["scripts/script.js", "scripts/editor.js"]) {
    edit(file, js => js.replaceAll('fetch("/data.json")', 'DemoStore.loadResponse()').replaceAll('fetch("/save",', 'DemoStore.saveResponse('));
}
fs.copyFileSync(path.join(docs, "pages/index.html"), path.join(docs, "index.html"));
edit("index.html", html => html.replaceAll("../styles/", "styles/").replaceAll("../scripts/", "scripts/").replace('href="editor.html"', 'href="pages/editor.html"')
    .replace("<title>Расписание занятий</title>", '<title>Автоматическое расписание занятий колледжа</title>\n<meta name="description" content="Демонстрация системы автоматического составления расписания колледжа с редактированием, проверкой пересечений и экспортом в Excel.">'));
fs.copyFileSync(path.join(root, "scripts/demo-store.js"), path.join(docs, "scripts/demo-store.js"));
fs.writeFileSync(path.join(docs, ".nojekyll"), "");
const site = "https://samoilov4ruslan-del.github.io/college-timetable-scheduler/";
edit("index.html", html => html.replace("</head>", '<link rel="canonical" href="' + site + '">\n<meta name="google-site-verification" content="m2kUjXlWWmYZJZkAYrdsKGkc_8K3eL2nX9mN7Wj5swI">\n</head>'));
fs.writeFileSync(path.join(docs, "robots.txt"), "User-agent: *\nAllow: /\nSitemap: " + site + "sitemap.xml\n");
fs.writeFileSync(path.join(docs, "sitemap.xml"), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' + site + '</loc></url></urlset>\n');

