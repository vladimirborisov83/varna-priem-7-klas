import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareData } from "../js/schools.js";
import { prepareCalendar, formatEventDate, eventStatus, nextEvent, groupByMonth, todayIso, countdown, daysBetween, formatDaysLeft } from "../js/dates.js";

const raw = JSON.parse(readFileSync(new URL("../data/schools.json", import.meta.url), "utf8"));
const { calendar } = prepareData(raw);
const find = text => calendar.events.find(e => e.title.startsWith(text)) ?? calendar.events.find(e => e.title.includes(text));

test("ключовите дати отговарят на заповедите на МОН от 31.08.2026", () => {
    assert.equal(calendar.year, 2027);
    // РД09-3339: НВО в VII клас
    assert.deepEqual([find("НВО по български").start, find("НВО по български").time], ["2027-06-18", "09:00"]);
    assert.deepEqual([find("НВО по математика").start, find("НВО по математика").time], ["2027-06-21", "09:00"]);
    assert.equal(find("НВО по чужд език").start, "2027-06-22");
    assert.deepEqual([find("Резултати от НВО").start, find("Резултати от НВО").until], ["2027-07-02", true]);
    // РД09-3340: прием в VIII клас
    const apply = find("Подаване на заявление за участие в класирането");
    assert.deepEqual([apply.start, apply.end], ["2027-07-09", "2027-07-12"]);
    assert.equal(find("Резултати от 1. етап").start, "2027-07-14");
    assert.equal(find("Резултати от 4. етап").start, "2027-08-05");
    // РД09-3341: изпити за способности
    assert.equal(find("изобразително изкуство").start, "2027-06-23");
    // подредени и всяко с източник от списъка
    for (let i = 1; i < calendar.events.length; i++) assert.ok(calendar.events[i - 1].start <= calendar.events[i].start);
    for (const e of calendar.events) assert.ok(calendar.sources.some(s => s.url === e.source), e.title);
});

test("формат на датите", () => {
    assert.equal(formatEventDate({ start: "2027-06-18", time: "09:00" }), "18 юни 2027, 09:00");
    assert.equal(formatEventDate({ start: "2027-07-09", end: "2027-07-12" }), "9–12 юли 2027");
    assert.equal(formatEventDate({ start: "2027-04-15", end: "2027-05-02" }), "15 април – 2 май 2027");
    assert.equal(formatEventDate({ start: "2027-07-02", until: true }), "до 2 юли 2027");
    assert.equal(formatEventDate({ start: "2027-06-23" }), "23 юни 2027");
});

test("минало, днес, предстои; следващото събитие", () => {
    const range = { start: "2027-07-09", end: "2027-07-12" };
    assert.equal(eventStatus(range, "2027-07-08"), "upcoming");
    assert.equal(eventStatus(range, "2027-07-09"), "now");
    assert.equal(eventStatus(range, "2027-07-12"), "now");
    assert.equal(eventStatus(range, "2027-07-13"), "past");
    const deadline = { start: "2027-07-02", until: true };
    assert.equal(eventStatus(deadline, "2027-06-01"), "upcoming");
    assert.equal(eventStatus(deadline, "2027-07-02"), "now");
    assert.equal(nextEvent(calendar.events, "2026-12-15").title, find("чужд език (по желание) – в училището").title);
    assert.equal(nextEvent(calendar.events, "2027-07-13").start, "2027-07-14");
    assert.equal(nextEvent(calendar.events, "2027-12-31"), null);
    assert.equal(todayIso(new Date(2027, 0, 5)), "2027-01-05");
});

test("групиране по месеци", () => {
    const groups = groupByMonth(calendar.events);
    assert.equal(groups[0].label, "февруари 2027");
    assert.ok(groups.some(g => g.label === "юли 2027" && g.events.length >= 10));
    assert.equal(groups.reduce((n, g) => n + g.events.length, 0), calendar.events.length);
});

test("prepareCalendar хваща грешки", () => {
    const src = "https://example.org/z.pdf";
    const cal = events => ({ year: 2027, sources: [{ title: "З", url: src }], events });
    const ev = extra => ({ title: "Т", group: "nvo", start: "2027-06-18", source: src, ...extra });
    assert.throws(() => prepareCalendar(cal([ev({ start: "2027-02-30" })])), /невалидна дата/);
    assert.throws(() => prepareCalendar(cal([ev({ end: "2027-06-01" })])), /невалиден край/);
    assert.throws(() => prepareCalendar(cal([ev({ group: "x" })])), /непозната група/);
    assert.throws(() => prepareCalendar(cal([ev({ source: "https://other" })])), /източникът/);
    assert.throws(() => prepareCalendar(cal([ev({ time: "9" })])), /невалиден час/);
    assert.throws(() => prepareCalendar(cal([ev({ end: "2027-06-20", until: true })])), /„до“/);
    assert.equal(prepareCalendar(undefined), null);
});

test("броячът сочи следващия задължителен изпит, после датите от приема", () => {
    const at = today => { const c = countdown(calendar.events, today); return c && [c.event.title, c.days]; };
    assert.deepEqual(at("2026-12-15"), ["НВО по български език и литература", 185]);
    assert.deepEqual(at("2027-06-17"), ["НВО по български език и литература", 1]);
    assert.deepEqual(at("2027-06-18"), ["НВО по български език и литература", 0]);
    assert.deepEqual(at("2027-06-19"), ["НВО по математика", 2]);
    assert.equal(countdown(calendar.events, "2027-06-22").event.start, "2027-07-09");
    assert.equal(at("2027-10-01"), null);
});

test("оставащи дни", () => {
    assert.equal(daysBetween("2027-03-27", "2027-03-29"), 2);   // през смяната на часа
    assert.equal(formatDaysLeft(1), "утре");
    assert.equal(formatDaysLeft(12), "след 12 дни");
});
