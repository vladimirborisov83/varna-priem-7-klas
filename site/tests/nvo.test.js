import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const section = html.slice(html.indexOf(`<section id="nvo"`), html.indexOf(`<section id="chances"`));
const [bel, math] = section.split(/(?=<h3 class="nvo-subject" id="nvo-math">)/);
const tables = part => [...part.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map(m => m[1]);
const sum = list => list.reduce((a, b) => a + Number(b), 0);
const taskPoints = table => [...table.matchAll(/<\/td><td>(\d+)/g)].map(m => m[1]);
const { calendar } = JSON.parse(read("data/schools.json"));

test("датите на двата изпита в раздела съвпадат с календара", () => {
    for (const [part, title] of [[bel, "НВО по български език и литература"], [math, "НВО по математика"]]) {
        const event = calendar.events.find(e => e.title === title);
        assert.ok(part.includes(`<time datetime="${event.start}T${event.time}">`), title);
    }
});

test("точките по задачи са общо 100, а критериите за преразказа – 35", () => {
    const [tasks, criteria] = tables(bel);
    assert.equal(taskPoints(tasks).length, 7);
    assert.equal(sum(taskPoints(tasks)), 100);
    assert.equal(sum([...criteria.matchAll(/<td>0–(\d)</g)].map(m => m[1])), 35);
    assert.equal(sum([...criteria.matchAll(/<\/th><td>(\d+)</g)].map(m => m[1])), 35);
});

test("математика: 65 точки за първата част и 35 за втората", () => {
    const points = taskPoints(tables(math)[0]);
    assert.equal(sum(points.slice(0, 2)), 65);
    assert.equal(sum(points.slice(2)), 35);
});

test("има 15 теми по български език, както в модела на МОН", () => {
    const topics = section.match(/<ol class="nvo-topics">([\s\S]*?)<\/ol>/)[1];
    assert.equal(topics.match(/<li>/g).length, 15);
});
