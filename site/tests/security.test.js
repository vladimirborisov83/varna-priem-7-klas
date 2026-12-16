import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const html = read("index.html");
const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? "";

test("Content-Security-Policy: без чужди скриптове и без unsafe-*", () => {
    const scripts = /script-src ([^;]+)/.exec(csp)?.[1] ?? "";
    assert.match(scripts, /^'self' 'sha256-[^']+'$/);
    assert.doesNotMatch(csp, /unsafe-|\*/);
    assert.ok(html.indexOf("Content-Security-Policy") < html.indexOf("<script"), "правилото трябва да е преди скриптовете");
});

test("вграденият скрипт отговаря на sha256 в Content-Security-Policy", () => {
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
    assert.equal(inline.length, 1);
    const hash = createHash("sha256").update(inline[0]).digest("base64");
    assert.ok(csp.includes(`'sha256-${hash}'`), "скриптът е променен – новият код е sha256-" + hash);
});

test("скриптовете и стиловете са само от сайта, без style и on… в HTML", () => {
    for (const [, src] of html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) assert.doesNotMatch(src, /^(https?:)?\/\//, src);
    for (const [tag] of html.matchAll(/<link rel="stylesheet"[^>]*>/g)) assert.doesNotMatch(tag, /\/\//, tag);
    assert.doesNotMatch(html, /<[a-z][^>]*\s(style|on[a-z]+)="/i);
});

test("копието на GoatCounter е непроменената официална версия count.v5.js", () => {
    // Кодът е от https://www.goatcounter.com/help/countjs-versions
    const hash = createHash("sha384").update(read("js/vendor/goatcounter.js")).digest("base64");
    assert.equal(hash, "atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ");
});

test("формите не се изпращат от браузъра – оценките не влизат в адреса, дори app.js да не се зареди", () => {
    assert.match(csp, /form-action 'none'/);
});

test("компонентите в GitHub Actions са фиксирани към точен commit", () => {
    const dir = new URL("../../.github/workflows/", import.meta.url);
    for (const file of readdirSync(dir)) {
        for (const [, ref] of readFileSync(new URL(file, dir), "utf8").matchAll(/uses:\s*(\S+)/g)) {
            assert.match(ref, /@[0-9a-f]{40}$/, `${file}: ${ref}`);
        }
    }
});
