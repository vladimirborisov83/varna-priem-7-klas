import { test } from "node:test";
import assert from "node:assert/strict";
import {
    gradeToPoints, computeScore, assessAgainstMinimum, assessAgainstRange, formatPoints, formatRange, MAX_SCORE
} from "../js/calc.js";

const w = (bel, math) => ({ bel, math });

test("оценки от свидетелството → точки (официалната скала)", () => {
    assert.equal(gradeToPoints(6), 50);
    assert.equal(gradeToPoints(5), 39);
    assert.equal(gradeToPoints(4), 26);
    assert.equal(gradeToPoints(3), 15);
    assert.throws(() => gradeToPoints(5.5), RangeError);
    assert.throws(() => gradeToPoints(2), RangeError);
});

test("пример от анализа: 90 БЕЛ, 85 мат., 6 и 5, коефициенти 2 + 2 → 439", () => {
    const r = computeScore({ bel: 90, math: 85, grade1: 6, grade2: 5 }, w(2, 2));
    assert.deepEqual(r, { nvo: 350, certificate: 89, total: 439 });
});

test("пример от анализа: утроена математика дава 434 за същия ученик", () => {
    assert.equal(computeScore({ bel: 90, math: 85, grade1: 6, grade2: 5 }, w(1, 3)).total, 434);
});

test("пример от анализа: 95 мат. / 70 БЕЛ – 25 т. разлика между 2+2 и 1+3", () => {
    const input = { bel: 70, math: 95, grade1: 6, grade2: 6 };
    assert.equal(computeScore(input, w(1, 3)).total - computeScore(input, w(2, 2)).total, 25);
});

test("максимумът е 500 при всяка разрешена комбинация", () => {
    for (const [bel, math] of [[2, 2], [3, 1], [1, 3]]) {
        assert.equal(computeScore({ bel: 100, math: 100, grade1: 6, grade2: 6 }, w(bel, math)).total, MAX_SCORE);
    }
});

test("десетични точки от НВО се закръглят до стотни", () => {
    assert.equal(computeScore({ bel: 88.75, math: 91.5, grade1: 6, grade2: 6 }, w(2, 2)).total, 460.5);
});

test("невалиден вход се отхвърля", () => {
    const ok = { bel: 50, math: 50, grade1: 5, grade2: 5 };
    assert.throws(() => computeScore({ ...ok, bel: 101 }, w(2, 2)), RangeError);
    assert.throws(() => computeScore({ ...ok, math: -1 }, w(2, 2)), RangeError);
    assert.throws(() => computeScore({ ...ok, bel: NaN }, w(2, 2)), RangeError);
    assert.throws(() => computeScore(ok, w(2, 3)), RangeError);
});

test("шанс спрямо минимума на паралелка: граници на „на ръба“ (±10 т.)", () => {
    assert.equal(assessAgainstMinimum(410, 400).level, "above");
    assert.equal(assessAgainstMinimum(409.99, 400).level, "edge");
    assert.equal(assessAgainstMinimum(390, 400).level, "edge");
    assert.equal(assessAgainstMinimum(389.99, 400).level, "below");
    assert.equal(assessAgainstMinimum(395, 400).diff, -5);
});

test("шанс спрямо диапазона на училище", () => {
    assert.equal(assessAgainstRange(480, 400, 470).level, "above");
    assert.equal(assessAgainstRange(475, 400, 470).level, "within");
    assert.equal(assessAgainstRange(430, 400, 470).level, "within");
    assert.equal(assessAgainstRange(405, 400, 470).level, "edge");
    assert.equal(assessAgainstRange(391, 400, 470).level, "edge");
    assert.equal(assessAgainstRange(389, 400, 470).level, "below");
    // Тесен диапазон (I ЕГ, 442–444): 450 т. е още „на ръба“, не „над всички“.
    assert.equal(assessAgainstRange(450, 442, 444).level, "edge");
});

test("числата се показват с десетична запетая", () => {
    assert.equal(formatPoints(429.5), "429,5");
    assert.equal(formatPoints(474.25), "474,25");
    assert.equal(formatPoints(30), "30");
    assert.equal(formatRange({ min: 429.5, max: 474.25 }), "429,5–474,25");
    assert.equal(formatRange({ min: 442, max: 442 }), "442");
});
