import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, sitemap, transformHtml } from "../tools/build.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const html = readFileSync(root + "index.html", "utf8");

test("production: версията в долната част, GoatCounter остава, без noindex", () => {
    const out = transformHtml(html, { target: "production", version: "2026.12.15" });
    assert.match(out, /<a id="site-version" href="https:\/\/github\.com\/vladimirborisov83\/varna-priem-7-klas\/releases\/tag\/v2026\.12\.15">2026\.12\.15<\/a>/);
    assert.match(out, /data-goatcounter/);
    assert.doesNotMatch(out, /noindex|staging-banner/);
});

test("staging: без GoatCounter, с noindex и лента", () => {
    const out = transformHtml(html, { target: "staging", version: "abc1234" });
    assert.doesNotMatch(out, /goatcounter\.com\/count|goatcounter\.js/);
    assert.match(out, /<meta name="robots" content="noindex, nofollow">/);
    assert.match(out, /<body[^>]*>\n<div class="staging-banner"/);
    assert.match(out, /тестова \(abc1234\)/);
});

test("transformHtml отказва невалидни входни данни", () => {
    assert.throws(() => transformHtml(html, { target: "prod", version: "1" }), /target/);
    assert.throws(() => transformHtml(html, { target: "production", version: "<x>" }), /версия/);
    assert.throws(() => transformHtml("<html></html>", { target: "production", version: "1" }), /мястото за версията/);
});

test("build копира само публичните файлове", () => {
    const tmp = mkdtempSync(join(tmpdir(), "varna-build-"));
    try {
        const out = join(tmp, "site");
        build({ root, out, target: "staging", version: "abc1234" });
        for (const p of ["index.html", "data/schools.json", "js/app.js", "css/styles.css", "fonts/sofia-sans-cyrillic.woff2", "fonts/OFL.txt", "calendar/all.ics", "calendar/nvo.ics", "robots.txt", "CNAME", ".nojekyll"]) assert.ok(existsSync(join(out, p)), p);
        const page = readFileSync(join(out, "index.html"), "utf8");
        assert.ok(page.includes('href="css/styles.css?v=abc1234"') && page.includes('src="js/app.js?v=abc1234"'));
        for (const f of readdirSync(join(out, "js")).filter(n => n.endsWith(".js"))) {
            assert.doesNotMatch(readFileSync(join(out, "js", f), "utf8"), /["']\.\/[\w-]+\.js["']/, f + ": import без версия");
        }
        for (const p of ["tests", "tools", "package.json", "README.md"]) assert.ok(!existsSync(join(out, p)), p);
        assert.equal(readFileSync(join(out, "CNAME"), "utf8").trim(), "staging.gimnazii.eu");
        assert.match(readFileSync(join(out, "robots.txt"), "utf8"), /Disallow: \/\n/);
        assert.ok(!existsSync(join(out, "sitemap.xml")), "тестовият сайт не се дава на търсачките");
    } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test("production: sitemap.xml с адреса от canonical и robots.txt, който не спира търсачките", () => {
    const tmp = mkdtempSync(join(tmpdir(), "varna-build-"));
    try {
        const out = join(tmp, "site");
        build({ root, out, target: "production", version: "2026.12.15.2" });
        const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)[1];
        const xml = readFileSync(join(out, "sitemap.xml"), "utf8");
        assert.ok(xml.includes(`<loc>${canonical}</loc><lastmod>2026-12-15</lastmod>`));
        const robots = readFileSync(join(out, "robots.txt"), "utf8");
        assert.ok(robots.includes(`Sitemap: ${canonical}sitemap.xml`));
        assert.doesNotMatch(robots, /Disallow/);
        assert.ok(!existsSync(join(out, "CNAME")));
    } finally { rmSync(tmp, { recursive: true, force: true }); }
    assert.doesNotMatch(sitemap("abc1234"), /lastmod/);
});
