import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const section = html.slice(html.indexOf(`<section id="nvo"`), html.indexOf(`<section id="exams"`));
const { calendar } = JSON.parse(read("data/schools.json"));

test("датата на НВО по БЕЛ в раздела съвпада с календара", () => {
    const event = calendar.events.find(e => e.title === "НВО по български език и литература");
    assert.ok(section.includes(`<time datetime="${event.start}T${event.time}">`));
});

test("точките по задачи са общо 100, а критериите за преразказа – 35", () => {
    const tables = [...section.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map(m => m[1]);
    const sum = list => list.reduce((a, b) => a + Number(b), 0);
    const tasks = [...tables[0].matchAll(/<\/td><td>(\d+)/g)].map(m => m[1]);
    assert.equal(tasks.length, 7);
    assert.equal(sum(tasks), 100);
    assert.equal(sum([...tables[1].matchAll(/<td>0–(\d)</g)].map(m => m[1])), 35);
    assert.equal(sum([...tables[1].matchAll(/<\/th><td>(\d+)</g)].map(m => m[1])), 35);
});

test("има 15 теми по български език, както в модела на МОН", () => {
    const topics = section.match(/<ol class="nvo-topics">([\s\S]*?)<\/ol>/)[1];
    assert.equal(topics.match(/<li>/g).length, 15);
});
