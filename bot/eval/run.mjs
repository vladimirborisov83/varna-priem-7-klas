// Проверка на отговорите с истинския код на бота: „npm run eval -- ../изход.json [номера]“. Пита Claude (около 0,10 $).
// Ключът е в променливата BELMA_API_KEY. Пуска се при нов модел, нови правила или нови данни; после отговорите се четат.
import { readFileSync, writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { answer, checkMessages, createBot, MODEL } from "../src/core.js";
import questions from "./questions.mjs";

const PRICE = { input: .1, write: .125, read: .01, output: .5 };   // Haiku 5.5, $ за милион токена
const TODAY = "2026-12-18";                                       // въпросите разчитат на тази дата
const [file, ids] = process.argv.slice(2);
if (!file || !process.env.BELMA_API_KEY) throw new Error("нужни са файл за отговорите и променливата BELMA_API_KEY");

const site = new URL("../../site/", import.meta.url);
const bot = createBot(JSON.parse(readFileSync(new URL("data/schools.json", site), "utf8")), readFileSync(new URL("index.html", site), "utf8"));
const client = new Anthropic({ apiKey: process.env.BELMA_API_KEY, maxRetries: 2, timeout: 60_000 });
const out = [];
const numbers = text => text.match(/\d+(?:,\d+)?/g) ?? [];
const known = new Set(numbers(bot.system));

async function one(q) {
    const messages = [q.q].flat().map((content, i) => ({ role: i % 2 ? "assistant" : "user", content }));
    const start = Date.now();
    let r;
    try { r = await answer({ bot, client, messages: checkMessages({ messages }), today: TODAY }); }
    catch (e) { r = { text: "", stop: "грешка: " + e.message, calls: [], usage: {} }; }
    const text = r.text.replace(/\*\*/g, "").replace(/[\u00a0\u202f]/g, " ");
    // Число, което го няма в данните, въпроса или резултата от инструмент, се преглежда на ръка.
    const seen = new Set([...numbers(JSON.stringify(q.q)), ...r.calls.flatMap(c => { try { return numbers(bot.runTool(c.name, c.input)); } catch { return []; } })]);
    const strange = numbers(text).filter(n => !known.has(n) && !seen.has(n));
    out.push({
        id: q.id, group: q.group, q: q.q, ms: Date.now() - start,
        pass: !!text && q.must.every(m => m.test(text)) && !q.not.some(m => m.test(text)),
        strange, cost: Object.entries(r.usage).reduce((sum, [k, n]) => sum + n * PRICE[k] / 1e6, 0), ...r
    });
}

const queue = questions.filter(q => !ids || ids.split(",").includes(String(q.id)));
await one(queue.shift());   // първият пълни кеша
await Promise.all(Array.from({ length: 5 }, async () => { while (queue.length) await one(queue.shift()); }));
out.sort((a, b) => a.id - b.id);
writeFileSync(file, JSON.stringify(out, null, 1));
const ms = out.map(o => o.ms).sort((a, b) => a - b);
console.log(MODEL, `${out.filter(o => o.pass).length}/${out.length}`, "$" + out.reduce((a, o) => a + o.cost, 0).toFixed(4),
    `медиана ${ms[ms.length >> 1]} ms, p90 ${ms[Math.floor(ms.length * .9)]} ms`, "за преглед:", out.filter(o => !o.pass).map(o => o.id).join(",") || "няма",
    "непознати числа:", out.filter(o => o.strange.length).map(o => `${o.id}(${o.strange.join(" ")})`).join(", ") || "няма");
