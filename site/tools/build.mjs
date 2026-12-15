// Сглобява публикуваните файлове (без tests/tools) в папка за GitHub Pages.
//   node tools/build.mjs --out ../_site --target production --version 2026.12.15
//   node tools/build.mjs --out ../_site --target staging --version abc1234
// production: само вписва версията в долната част на страницата.
// staging: освен това маха GoatCounter, добавя noindex, robots.txt, лента „Тестова версия“ и CNAME.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

export const PUBLIC = ["index.html", "css", "js", "data", "images", "img"];
export const PRODUCTION_URL = "https://varna.gimnazii.eu/";
export const STAGING_DOMAIN = "staging.gimnazii.eu";
const RELEASES = "https://github.com/vladimirborisov83/varna-priem-7-klas/releases/tag/";
const VERSION_SLOT = `<span id="site-version">локално копие</span>`;
const GOATCOUNTER = /\n<script data-goatcounter=[^\n]*<\/script>/;

const escape = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Променя index.html за съответната среда. Хвърля грешка, ако очакваните места липсват. */
export function transformHtml(html, { target, version }) {
    if (!["production", "staging"].includes(target)) throw new Error("target трябва да е production или staging");
    if (!/^[\w.-]+$/.test(version ?? "")) throw new Error("невалидна версия: " + version);
    if (!html.includes(VERSION_SLOT)) throw new Error("липсва мястото за версията в index.html");
    if (target === "production") {
        return html.replace(VERSION_SLOT, `<a id="site-version" href="${RELEASES}v${version}">${escape(version)}</a>`);
    }
    if (!GOATCOUNTER.test(html)) throw new Error("липсва скриптът на GoatCounter в index.html");
    return html
        .replace(VERSION_SLOT, `<span id="site-version">тестова (${escape(version)})</span>`)
        .replace(GOATCOUNTER, "")
        .replace(`<meta charset="UTF-8">`, `<meta charset="UTF-8">\n<meta name="robots" content="noindex, nofollow">`)
        .replace(/<body([^>]*)>/, `<body$1>\n<div class="staging-banner" role="note">Тестова версия – може да има грешки. Истинският сайт е <a href="${PRODUCTION_URL}">varna.gimnazii.eu</a>.</div>`);
}

export function build({ root, out, target, version }) {
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    for (const p of PUBLIC) cpSync(join(root, p), join(out, p), { recursive: true });
    const html = readFileSync(join(root, "index.html"), "utf8");
    writeFileSync(join(out, "index.html"), transformHtml(html, { target, version }));
    if (target === "staging") {
        writeFileSync(join(out, "robots.txt"), "User-agent: *\nDisallow: /\n");
        writeFileSync(join(out, "CNAME"), STAGING_DOMAIN + "\n");
        writeFileSync(join(out, ".nojekyll"), "");
    }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const { values } = parseArgs({ options: { out: { type: "string" }, target: { type: "string" }, version: { type: "string" } } });
    if (!values.out) throw new Error("липсва --out");
    build({ root: fileURLToPath(new URL("..", import.meta.url)), ...values });
    console.log(`${values.target} ${values.version} → ${values.out}`);
}
