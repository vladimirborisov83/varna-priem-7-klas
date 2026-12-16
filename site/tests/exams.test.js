import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isMonUrl, prepareExams } from "../js/exams.js";
import { prepareData } from "../js/schools.js";

const raw = JSON.parse(readFileSync(new URL("../data/schools.json", import.meta.url), "utf8"));
const { exams } = prepareData(raw);

test("изпитите са за последните пет години, най-новата първа, адресите са на сайта на МОН (без математиката от 2026 г.)", () => {
    assert.deepEqual(exams.years.map(y => y.year), [2026, 2025, 2024, 2023, 2022]);
    for (const y of exams.years) {
        for (const key of ["bel", "math"]) if (y[key] && `${y.year} ${key}` !== "2026 math") assert.match(y[key], /^https:\/\/www\.mon\.bg\/nfs\/\d{4}\/\d{2}\/.+\.pdf$/, `${y.year} ${key}`);
    }
    assert.equal(isMonUrl(exams.years[0].math), false);   // копие в сайта на БНТ
    assert.deepEqual(exams.years[0].minutes, { bel: 75, math: 90 });
    // за 2025 г. и за БЕЛ от 2026 г. още няма проверени преки адреси – показва се връзка към архива
    assert.equal(exams.years[0].bel, null);
    assert.equal(exams.years[1].math, null);
    assert.equal(exams.years.find(y => y.year === 2024).minutes.math, 75);
});

test("prepareExams хваща грешки", () => {
    const ok = { archiveUrl: "https://example.org/", years: [{ year: 2024 }] };
    assert.ok(prepareExams(ok));
    assert.equal(prepareExams(undefined), null);
    assert.throws(() => prepareExams({ ...ok, archiveUrl: "" }), /archiveUrl/);
    assert.throws(() => prepareExams({ ...ok, years: [] }), /години/);
    assert.throws(() => prepareExams({ ...ok, years: [{ year: 2024 }, { year: 2024 }] }), /повтаряща/);
    assert.throws(() => prepareExams({ ...ok, years: [{ year: 2024, bel: "http://x" }] }), /адрес/);
    assert.throws(() => prepareExams({ ...ok, years: [{ year: 2024, minutes: 0 }] }), /продължителност/);
    assert.throws(() => prepareExams({ ...ok, years: [{ year: 2024, minutes: { mat: 75 } }] }), /продължителност/);
});
