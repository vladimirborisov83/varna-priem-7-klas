// Сглобява публикуваните файлове (без tests/tools) в папка за GitHub Pages.
//   node tools/build.mjs --out ../_site --target production --version 2026.12.15
//   node tools/build.mjs --out ../_site --target staging --version abc1234
// И двете: „?v=версия“ към CSS и JS, за да не смесва браузърът нова страница със стари файлове от кеша (10 мин.).
// production: вписва версията в долната част на страницата; добавя sitemap.xml и robots.txt за търсачките.
// staging: освен това маха GoatCounter, добавя noindex, robots.txt, лента „Тестова версия“, бота БЕЛМА и CNAME.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { writeCalendar } from "./calendar.mjs";

export const PUBLIC = ["index.html", "css", "js", "data", "images", "img", "fonts"];
export const PRODUCTION_URL = "https://varna.gimnazii.eu/";
export const STAGING_DOMAIN = "staging.gimnazii.eu";
/* Сървърът на бота (bot/). Празно – ботът не се добавя никъде. Истинският сайт винаги се сглобява без него. */
export const BOT_URL = "https://belma.gimnazii.workers.dev/ask";
export const BOT_FILES = ["js/bot.js", "js/bot-ui.js", "css/bot.css"];
const RELEASES = "https://github.com/vladimirborisov83/varna-priem-7-klas/releases/tag/";
const VERSION_SLOT = `<span id="site-version">локално копие</span>`;
const GOATCOUNTER = /\n<script data-goatcounter=[^\n]*<\/script>/;

const escape = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const ASSETS = [`href="css/styles.css"`, `src="js/app.js"`];

/** Добавя версията към относителните import-и между модулите. */
export function versionImports(js, version) {
    return js.replace(/(\bfrom\s+"\.\/[\w-]+\.js)"/g, `$1?v=${version}"`);
}

/** Добавя бота: адреса му, стиловете, скрипта и разрешението в Content-Security-Policy. */
export function addBot(html, url, version) {
    const connect = "connect-src 'self'";
    if (!html.includes(connect)) throw new Error("липсва connect-src в index.html");
    return html
        .replace(connect, `${connect} ${new URL(url).origin}`)
        .replace("</head>", `<meta name="bot-url" content="${escape(url)}">
<link rel="stylesheet" href="css/bot.css?v=${version}">
<script type="module" src="js/bot-ui.js?v=${version}"></script>
</head>`);
}

/** Променя index.html за съответната среда. Хвърля грешка, ако очакваните места липсват. */
export function transformHtml(html, { target, version, botUrl = BOT_URL }) {
    if (!["production", "staging"].includes(target)) throw new Error("target трябва да е production или staging");
    if (!/^[\w.-]+$/.test(version ?? "")) throw new Error("невалидна версия: " + version);
    if (!html.includes(VERSION_SLOT)) throw new Error("липсва мястото за версията в index.html");
    for (const asset of ASSETS) {
        if (!html.includes(asset)) throw new Error("липсва в index.html: " + asset);
        html = html.replace(asset, `${asset.slice(0, -1)}?v=${version}"`);
    }
    if (target === "production") {
        return html.replace(VERSION_SLOT, `<a id="site-version" href="${RELEASES}v${version}">${escape(version)}</a>`);
    }
    if (!GOATCOUNTER.test(html)) throw new Error("липсва скриптът на GoatCounter в index.html");
    if (botUrl) html = addBot(html, botUrl, version);
    return html
        .replace(VERSION_SLOT, `<span id="site-version">тестова (${escape(version)})</span>`)
        .replace(GOATCOUNTER, "")
        .replace(`<meta charset="UTF-8">`, `<meta charset="UTF-8">\n<meta name="robots" content="noindex, nofollow">`)
        .replace(/<body([^>]*)>/, `<body$1>\n<div class="staging-banner" role="note">Тестова версия – може да има грешки. Истинският сайт е <a href="${PRODUCTION_URL}">varna.gimnazii.eu</a>.</div>`);
}

/** Карта на сайта за търсачките; датата на промяна е от версията (2026.12.15.2 → 2026-12-15). */
export function sitemap(version) {
    const day = /^(\d{4})\.(\d{2})\.(\d{2})(\.\d+)?$/.exec(version);
    const lastmod = day ? `<lastmod>${day[1]}-${day[2]}-${day[3]}</lastmod>` : "";
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${PRODUCTION_URL}</loc>${lastmod}</url>
</urlset>
`;
}

export function build({ root, out, target, version, botUrl = BOT_URL }) {
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    for (const p of PUBLIC) cpSync(join(root, p), join(out, p), { recursive: true });
    const html = readFileSync(join(root, "index.html"), "utf8");
    writeFileSync(join(out, "index.html"), transformHtml(html, { target, version, botUrl }));
    if (target === "production" || !botUrl) for (const f of BOT_FILES) rmSync(join(out, f));
    for (const name of readdirSync(join(out, "js")).filter(n => n.endsWith(".js"))) {
        const file = join(out, "js", name);
        writeFileSync(file, versionImports(readFileSync(file, "utf8"), version));
    }
    writeCalendar(root, out);
    if (target === "production") {
        writeFileSync(join(out, "sitemap.xml"), sitemap(version));
        writeFileSync(join(out, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${PRODUCTION_URL}sitemap.xml\n`);
    }
    if (target === "staging") {
        writeFileSync(join(out, "robots.txt"), "User-agent: *\nDisallow: /\n");
        writeFileSync(join(out, "CNAME"), STAGING_DOMAIN + "\n");
        writeFileSync(join(out, ".nojekyll"), "");
    }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const { values } = parseArgs({ options: { out: { type: "string" }, target: { type: "string" }, version: { type: "string" }, "bot-url": { type: "string" } } });
    if (!values.out) throw new Error("липсва --out");
    build({ root: fileURLToPath(new URL("..", import.meta.url)), ...values, botUrl: values["bot-url"] });
    console.log(`${values.target} ${values.version} → ${values.out}`);
}
