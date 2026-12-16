import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareData } from "../js/schools.js";
import { DIPLOMA_SUBJECTS, subjectFor, classHistory, assessClass, assessAll, countLevels, classKey, compareWithHistory } from "../js/chances.js";

const data = prepareData(JSON.parse(readFileSync(new URL("../data/schools.json", import.meta.url), "utf8")));
const school = id => data.schools.find(s => s.id === id);
const allSix = Object.fromEntries(DIPLOMA_SUBJECTS.map(s => [s.id, 6]));

test("всеки предмет от формулите на паралелките има поле в свидетелството", () => {
    for (const s of data.schools) for (const c of s.classes) for (const name of c.certificateSubjects) {
        assert.ok(subjectFor(name), `${s.id}/${c.code}: няма поле за „${name}“`);
    }
    assert.equal(subjectFor("Информационни технологии").id, "it");
});

test("балът за паралелка е по нейната формула", () => {
    const mg = school("mg");
    const cls = mg.classes[0];                       // 1 × БЕЛ + 3 × мат.; свидетелство: БЕЛ и математика
    assert.deepEqual(cls.weights, { bel: 1, math: 3 });
    const r = assessClass(mg, cls, { bel: 90, math: 100, grades: { bel: 5, math: 6 } });
    assert.equal(r.score.total, 90 + 300 + 39 + 50);
    assert.equal(r.diff, Math.round((479 - cls.minScore) * 100) / 100);
});

test("нива: над, близо, под; липсваща оценка, изпит", () => {
    // Измислена паралелка без история – само праговете ±10 т.
    const cls = { name: "X", code: "1", minScore: 400, weights: { bel: 2, math: 2 }, aptitudeExam: false,
        certificateSubjects: ["Български език и литература", "Математика"] };
    const s = { id: "x", name: "X", history: [], classes: [cls] };
    const at = total => {
        // 2 × БЕЛ + 2 × мат.: избираме НВО така, че балът да е точно total
        const subj = cls.certificateSubjects.map(n => subjectFor(n).id);
        const grades = Object.fromEntries(subj.map(id => [id, 6]));
        const nvo = (total - 100) / (cls.weights.bel + cls.weights.math);
        return assessClass(s, cls, { bel: nvo, math: nvo, grades }, 10);
    };
    assert.equal(cls.weights.bel + cls.weights.math, 4);
    assert.equal(at(cls.minScore + 10).level, "above");
    assert.equal(at(cls.minScore + 9.5).level, "edge");
    assert.equal(at(cls.minScore - 10).level, "edge");
    assert.equal(at(cls.minScore - 10.5).level, "below");

    const missing = assessClass(s, cls, { bel: 90, math: 90, grades: {} });
    assert.equal(missing.level, "missing");
    assert.deepEqual(missing.missing, cls.certificateSubjects);

    const dance = school("karavelov").classes.find(c => c.aptitudeExam);
    assert.equal(assessClass(school("karavelov"), dance, { bel: 90, math: 90, grades: allSix }).level, "aptitude");
});

test("предходните години: същата паралелка по код; по-висок минимум тогава сваля „над“ до „близо“", () => {
    const mg = school("mg");
    const cls = mg.classes.find(c => c.code === "02134");   // немски, 2022 г.: 493,5
    const hist = classHistory(mg, cls);
    assert.deepEqual(hist.map(h => h.year), [2025, 2024, 2023, 2022]);
    assert.equal(hist.at(-1).minScore, 493.5);

    // 490 т.: над минимума за 2026 с поне 10 т., но под минимума през 2022 г.
    const r = assessClass(mg, cls, { bel: 90, math: 100, grades: { bel: 6, math: 6 } });
    assert.equal(r.score.total, 490);
    assert.ok(r.diff >= 10);
    assert.equal(r.level, "edge");
    assert.ok(r.harderYears.includes(2022));

    // Повечето професионални паралелки са с нови кодове от 2026 г.
    assert.deepEqual(classHistory(school("computer"), school("computer").classes[0]), []);
});

test("всички паралелки: подредба и броене", () => {
    const rows = assessAll(data.schools, { bel: 80, math: 80, grades: allSix });
    assert.equal(rows.length, 139);
    const counts = countLevels(rows);
    assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), 139);
    assert.equal(counts.missing, 0);
    assert.equal(counts.unknown, 0);
    // по ниво; „над“ – от най-силната паралелка, „близо“ и „под“ – от най-малката разлика
    const order = ["above", "edge", "below", "missing", "unknown", "aptitude"];
    for (let i = 1; i < rows.length; i++) {
        const a = rows[i - 1], b = rows[i];
        assert.ok(order.indexOf(a.level) <= order.indexOf(b.level), "ниво");
        if (a.level === b.level && a.level === "above") assert.ok(a.cls.minScore >= b.cls.minScore, "над: от най-високия минимум");
        else if (a.level === b.level && a.diff != null) assert.ok(a.diff >= b.diff, "близо/под: от най-малката липса");
    }
    assert.equal(rows.at(-1).level, "aptitude");
});

test("ключът на паралелка е уникален", () => {
    const keys = data.schools.flatMap(s => s.classes.map(c => classKey(s, c)));
    assert.equal(new Set(keys).size, keys.length);
});

test("сравнение с предходните години: по паралелка и по диапазон на училището", () => {
    const sch = school("nayden-gerov");
    const cls = sch.classes.find(c => c.code === "01788");   // профил „Софтуерни и хардуерни науки“
    const byClass = compareWithHistory(sch, cls, 340);
    assert.deepEqual(byClass.map(r => r.year), [2025, 2024, 2023, 2022]);          // най-новата първа
    assert.deepEqual(byClass.map(r => [r.min, r.diff, r.level]),
        [[325.75, 14.25, "above"], [343.75, -3.75, "edge"], [309, 31, "above"], [313.5, 26.5, "above"]]);

    const bySchool = compareWithHistory(sch, null, 340);
    assert.deepEqual(bySchool.map(r => r.year), [2025, 2024, 2023, 2022]);
    assert.equal(bySchool[0].min, 325.75);
    assert.equal(bySchool[0].max, 329);
    assert.equal(bySchool[0].level, "above");

    // паралелка без съвпадение по код в предходните години → празен списък, не грешка
    assert.deepEqual(compareWithHistory(school("computer"), school("computer").classes[0], 300), []);
});
