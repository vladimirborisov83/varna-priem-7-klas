import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareData } from "../js/schools.js";
import { calendarFiles, foldLine, sofiaToUtc } from "../js/ics.js";

const data = prepareData(JSON.parse(readFileSync(new URL("../data/schools.json", import.meta.url), "utf8")));
const files = calendarFiles(data.calendar, data.meta.updated);
const unfold = s => s.replaceAll("\r\n ", "");
const event = title => data.calendar.events.find(e => e.title.startsWith(title));
const fileFor = title => unfold(files[event(title).id + ".ics"]);

test("българско време към UTC, лятно и зимно", () => {
    assert.equal(sofiaToUtc("2027-06-18", "09:00"), "20270618T060000Z");
    assert.equal(sofiaToUtc("2027-01-18", "09:00"), "20270118T070000Z");
});

test("има файл за всички дати, за всяка група и за всяко събитие", () => {
    const count = s => s.split("BEGIN:VEVENT").length - 1;
    assert.equal(count(files["all.ics"]), data.calendar.events.length);
    assert.equal(count(files["nvo.ics"]), data.calendar.events.filter(e => e.group === "nvo").length);
    for (const e of data.calendar.events) assert.equal(count(files[e.id + ".ics"]), 1, e.title);
});

test("изпит с час, период и краен срок", () => {
    assert.match(fileFor("НВО по български"), /\r\nDTSTART:20270618T060000Z\r\n/);
    // краят на целодневно събитие е денят след последния
    assert.match(fileFor("Подаване на заявление за участие"), /DTSTART;VALUE=DATE:20270709\r\nDTEND;VALUE=DATE:20270713\r\n/);
    assert.match(fileFor("Резултати от НВО"), /SUMMARY:Резултати от НВО \(до 2 юли 2027\)\r\n/);
});

test("редовете са до 75 байта, с CRLF и без счупени букви", () => {
    for (const [name, text] of Object.entries(files)) {
        assert.ok(text.endsWith("END:VCALENDAR\r\n"), name);
        for (const line of text.split("\r\n")) {
            assert.ok(!line.includes("\n") && Buffer.byteLength(line) <= 75, `${name}: ${line}`);
        }
    }
    const long = "SUMMARY:" + "щ".repeat(100);
    assert.equal(unfold(foldLine(long)), long);
});
