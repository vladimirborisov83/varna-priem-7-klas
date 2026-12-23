import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MAX_QUESTION, MAX_TURNS, conversation, parseAnswer, parseInline, personalData } from "../js/bot.js";
import { answer, checkMessages, createBot, sectionText, strayWord, todayInSofia } from "../../bot/src/core.js";
import { VisitorLimits } from "../../bot/src/limiter.js";
import { BOT_FILES, build, transformHtml } from "../tools/build.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const raw = JSON.parse(readFileSync(root + "data/schools.json", "utf8"));
const html = readFileSync(root + "index.html", "utf8");
const bot = createBot(raw, html);
const botUrl = "https://belma.example.workers.dev/ask";

test("ботът е в двете версии само когато има адрес", () => {
    const tmp = mkdtempSync(join(tmpdir(), "varna-bot-"));
    try {
        build({ root, out: join(tmp, "p"), target: "production", version: "2026.12.18", botUrl });
        build({ root, out: join(tmp, "s"), target: "staging", version: "abc1234", botUrl });
        build({ root, out: join(tmp, "n"), target: "production", version: "2026.12.18", botUrl: "" });
        for (const f of BOT_FILES) {
            assert.ok(existsSync(join(tmp, "p", f)), "production: " + f);
            assert.ok(existsSync(join(tmp, "s", f)), "staging: " + f);
            assert.ok(!existsSync(join(tmp, "n", f)), "без адрес: " + f);
        }
        assert.doesNotMatch(readFileSync(join(tmp, "n", "index.html"), "utf8"), /bot-ui|bot\.css|bot-url|workers\.dev/);
    } finally { rmSync(tmp, { recursive: true, force: true }); }
});

for (const target of ["production", "staging"]) {
    test(`${target}: Content-Security-Policy разрешава само сървъра на бота`, () => {
        const page = transformHtml(html, { target, version: "2026.12.18", botUrl });
        const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(page)[1];
        assert.match(csp, /connect-src 'self' https:\/\/belma\.example\.workers\.dev /);
        assert.doesNotMatch(csp, /\*|unsafe-/);
        assert.ok(page.includes('src="js/bot-ui.js?v=2026.12.18"'));
        assert.ok(page.includes('<meta name="bot-url" content="https://belma.example.workers.dev/ask">'));
    });
}

test("сървърът приема истинския и тестовия сайт", () => {
    const config = readFileSync(root + "../bot/wrangler.jsonc", "utf8");
    const origins = /"ALLOWED_ORIGINS": "([^"]+)"/.exec(config)[1].split(",");
    assert.deepEqual(origins.sort(), ["https://staging.gimnazii.eu", "https://varna.gimnazii.eu"]);
});

test("данните за бота: всички училища и дати, без празни места", () => {
    for (const s of raw.schools) assert.ok(bot.system.includes(`${s.name} [#school-${s.id}]`), s.id);
    for (const e of raw.calendar.events) assert.ok(bot.system.includes(e.title), e.title);
    assert.doesNotMatch(bot.system, /undefined|NaN|\[object|&[a-z]+;|<\/?[a-z]+[ >]/);
    assert.match(sectionText(html, "nvo"), /Задачи \| 24 – 21 с отговор/);
    assert.match(bot.system, /21 с отговор \(14 с избираем отговор и 7 с кратък/);
    assert.match(bot.system, /\nруски \(5\): .*Гео Милев/);
    assert.throws(() => sectionText(html, "няма"), /липсва раздел/);
});

test("адресите, които ботът дава, съществуват в страницата", () => {
    for (const [, id] of bot.system.matchAll(/#([a-z][\w-]*)/g)) {
        if (!id.startsWith("school-")) assert.ok(html.includes(`id="${id}"`), "#" + id);
    }
});

test("инструментите смятат като калкулатора", () => {
    const scores = bot.runTool("calculate_scores", { nvo_bel: 85.5, nvo_math: 92, grades: { bel: 6, math: 6 }, school_id: "mg" });
    assert.match(scores, /бал 461,5, мин\. 474,25 → не достигат 12,75/);
    assert.match(bot.runTool("points_needed", { nvo_bel: 90, grades: { bel: 6, math: 6 }, school_id: "first-language" }), /мин\. 444\): поне 82 точки по математика/);
    assert.match(bot.runTool("points_needed", { nvo_math: 60, grades: { bel: 5, math: 5 }, school_id: "trade" }), /недостижимо, трябват 109,5/);
    const found = bot.runTool("find_classes_by_score", { total: 250, school_id: "technical" });
    assert.match(found, /Балът НЕ стига, липсват до 10 т\. \(1\)/);
    assert.match(found, /минимумът е до 250 \(8\)/);
});

test("инструментите отказват невалидни числа и имена", () => {
    assert.throws(() => bot.runTool("calculate_scores", { nvo_bel: 80, nvo_math: 120, grades: { bel: 6, math: 6 } }), RangeError);
    assert.throws(() => bot.runTool("points_needed", { nvo_bel: 50, nvo_math: 50, grades: {}, school_id: "mg" }), /точно един/);
    assert.throws(() => bot.runTool("find_classes_by_score", { total: 900 }), /от 0 до 500/);
    assert.throws(() => bot.runTool("find_classes_by_score", { total: 300, school_id: "x" }), /непознато училище/);
    assert.throws(() => bot.runTool("toString", {}), /непознат инструмент/);
});

test("личните данни се спират, а балове и дати – не", () => {
    for (const t of ["ЕГН 1301010000", "тел. 0888123456", "0888 123 456", "+359 888 123 456", "052/612 345", "ivan@abv.bg"]) assert.ok(personalData(t), t);
    for (const t of ["Имам 85,5 и 92 точки", "паралелка 01747", "18.06.2027 09:00", "2022 2023 2024 2025", "балове 444 443 442 474,25 454,25", "0 по математика и 100 по БЕЛ"]) assert.equal(personalData(t), null, t);
});

test("checkMessages приема само правилен разговор", () => {
    const user = content => ({ role: "user", content }), belma = content => ({ role: "assistant", content });
    assert.deepEqual(checkMessages({ messages: [user("а"), belma("б"), user("в")] }).length, 3);
    const code = messages => { try { checkMessages({ messages }); } catch (e) { return e.code; } };
    for (const bad of [undefined, [], "текст", [belma("а")], [user("а"), user("б"), user("в")], [user("а"), belma("б")], [user(" ")], [user(5)], [{ role: "system", content: "а" }], [null]]) {
        assert.equal(code(bad), "bad_request", JSON.stringify(bad));
    }
    assert.equal(code([user("а".repeat(MAX_QUESTION + 1))]), "too_long");
    assert.equal(code([user("тел. 0888123456")]), "personal_data");
    const long = Array.from({ length: 20 }, (_, i) => i % 2 ? belma("б") : user("а"));
    assert.equal(conversation(long, "нов").length, MAX_TURNS * 2 - 1);
    assert.equal(checkMessages({ messages: conversation(long, "нов") }).at(-1).content, "нов");
});

test("answer изпълнява инструмента и връща грешката му на модела", async () => {
    const sent = [];
    const usage = { input_tokens: 1, output_tokens: 1 };
    const replies = [
        { stop_reason: "tool_use", usage, content: [{ type: "tool_use", id: "1", name: "find_classes_by_score", input: { total: 250, school_id: "technical" } }, { type: "tool_use", id: "2", name: "няма", input: {} }] },
        { stop_reason: "end_turn", usage, content: [{ type: "thinking", thinking: "" }, { type: "text", text: "Готово." }] }
    ];
    const client = { messages: { create: async p => { sent.push(structuredClone(p)); return replies[sent.length - 1]; } } };
    const r = await answer({ bot, client, messages: [{ role: "user", content: "?" }], today: "2026-12-18" });
    assert.equal(r.text, "Готово.");
    const [ok, bad] = sent[1].messages.at(-1).content;
    assert.match(ok.content, /Рекламна графика/);
    assert.equal(bad.is_error, true);
    const refusal = { messages: { create: async () => ({ stop_reason: "refusal", usage, content: [{ type: "text", text: "част" }] }) } };
    assert.equal((await answer({ bot, client: refusal, messages: [], today: "2026-12-18" })).text, "");
    const endless = { messages: { create: async () => replies[0] } };
    assert.equal((await answer({ bot, client: endless, messages: [], today: "2026-12-18" })).stop, "max_steps");
});

test("отговор с изпусната английска дума се иска още веднъж", async () => {
    assert.equal(strayWord("Съжалявам, but мога да помагам само за Варна."), "but");
    assert.equal(strayWord("попитай училището directly или РУО"), "directly");
    assert.ok(strayWord("Частните училища също пpeподават испански."));
    for (const t of ["Виж [сайта](https://vmg.bg/) или cko-varna.bg, [vmg.bg](https://vmg.bg/).", "Изпитът B1 е за IV ЕГ.", "Yes, there are three classes in Варна."]) assert.equal(strayWord(t), null, t);
    const texts = ["Съжалявам, but не.", "Съжалявам, не."];
    const client = { messages: { create: async () => ({ stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: "text", text: texts.shift() ?? "but пак на български" }] }) } };
    assert.equal((await answer({ bot, client, messages: [], today: "2026-12-18" })).text, "Съжалявам, не.");
    assert.equal((await answer({ bot, client, messages: [], today: "2026-12-18" })).text, "but пак на български");
});

test("ограниченията за посетител: минута, час, отделно за всеки", () => {
    const limits = new VisitorLimits({ minute: 2, hour: 3 });
    assert.equal(limits.take("а", 0), null);
    assert.equal(limits.take("а", 1000), null);
    assert.equal(limits.take("а", 2000), "minute");
    assert.equal(limits.take("б", 2000), null);
    assert.equal(limits.take("а", 70_000), null);
    assert.equal(limits.take("а", 140_000), "hour");
    assert.equal(limits.take("а", 3_700_000), null);
});

test("отговорът се разчита на блокове, а опасните връзки остават текст", () => {
    const blocks = parseAnswer("Да:\n\n- **МГ**: 474,25\n- [Дати](#dates)\n\n1. едно\n2. две");
    assert.deepEqual(blocks.map(b => b.type), ["p", "ul", "ol"]);
    assert.deepEqual(blocks[1].items[0], [{ bold: [{ text: "МГ" }] }, { text: ": 474,25" }]);
    assert.deepEqual(blocks[1].items[1], [{ text: "Дати", href: "#dates" }]);
    for (const t of ["[x](javascript:alert(1))", "[x](data:text/html,a)", "[x](http://example.com)", "<img src=x>"]) assert.ok(parseInline(t).every(p => !p.href), t);
    assert.equal(parseAnswer("21. юни е изпитът")[0].type, "ol");
});

test("датата е по българско време", () => {
    assert.equal(todayInSofia(new Date("2026-12-18T22:30:00Z")), "2026-12-19");
});
