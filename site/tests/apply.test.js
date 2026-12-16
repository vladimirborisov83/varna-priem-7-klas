import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const section = html.slice(html.indexOf(`<section id="apply"`), html.indexOf(`<section id="dates"`));
const { calendar } = JSON.parse(read("data/schools.json"));
const step = title => {
    const item = section.split("<li>").find(part => part.includes(`<h4>${title}`));
    assert.ok(item, title);
    return [...item.matchAll(/<time datetime="([\d-]+)">/g)].map(m => m[1]);
};
const dates = title => {
    const event = calendar.events.find(e => e.title.startsWith(title));
    assert.ok(event, title);
    return [event.start, event.end].filter(Boolean);
};

test("датите в стъпките съвпадат с календара", () => {
    const expected = {
        "Изпит за способности": ["Заявление за изпит за проверка на способностите"],
        "Яви се на НВО": ["НВО по български език и литература", "НВО по математика", "Резултати от НВО"],
        "Подай заявление": ["Подаване на заявление за участие в класирането"],
        "Виж резултата": ["Резултати от 1. етап"],
        "Запиши се или": ["Записване на класираните или заявление за 2. етап"],
        "2. етап": ["Резултати от 2. етап", "Записване на класираните на 2. етап"],
        "3. и 4. етап": ["Заявление за 3. етап", "Заявление за 4. етап"]
    };
    for (const [title, events] of Object.entries(expected)) {
        // Последната стъпка е последвана от общия текст с крайния срок 10 септември и въпросите.
        assert.deepEqual(step(title).slice(0, events.flatMap(dates).length), events.flatMap(dates), title);
    }
});

test("видимият ден и месец отговарят на датата", () => {
    const months = ["май", "юни", "юли", "август", "септември"];
    const times = [...section.matchAll(/<time datetime="(\d{4})-(\d\d)-(\d\d)">(\d+)(?: (\p{L}+))?<\/time>/gu)];
    assert.equal(times.length, section.match(/<time /g).length);
    const known = new Set(calendar.events.flatMap(e => [e.start, e.end]));
    for (const [, year, month, day, shown, name] of times) {
        assert.equal(Number(year), calendar.year);
        assert.equal(Number(day), Number(shown));
        if (name) assert.equal(months.indexOf(name) + 5, Number(month));
        assert.ok(known.has(`${year}-${month}-${day}`), `${year}-${month}-${day} липсва в календара`);
    }
});

test("вътрешните връзки водят до съществуващи раздели", () => {
    for (const [, id] of section.matchAll(/href="#([\w-]+)"/g)) assert.ok(html.includes(`id="${id}"`), id);
});
