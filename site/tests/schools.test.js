import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { prepareData, filterSchools, sortSchools, scoreSummary, parseSchoolHash, normalizeText, formulaDefaults, yearRanges, chartScale, classGroups, schoolGroups, formatPlaces, mapsUrl, programNames } from "../js/schools.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const raw = JSON.parse(readFileSync(root + "data/schools.json", "utf8"));
const data = prepareData(raw);
const ids = list => list.map(s => s.id);

test("реалните данни минават проверката", () => {
    assert.equal(data.schools.length, 27);
    for (const s of data.schools) {
        if (s.minScores) assert.ok(s.minScores.min <= s.minScores.max, s.id);
        if (s.aptitudeExam) assert.equal(s.minScores, null, `${s.id}: с изпит, но с минимален бал`);
        assert.ok(s.specialties.length > 0, s.id);
    }
});

test("всяка снимка съществува в двата размера, с малки букви", () => {
    for (const s of data.schools.filter(s => s.image)) {
        assert.equal(s.image, s.image.toLowerCase(), s.id);
        for (const size of [600, 1200]) {
            assert.ok(existsSync(`${root}images/${s.image}-${size}.jpg`), `${s.image}-${size}.jpg`);
        }
        assert.ok(s.logoSource && existsSync(`${root}images/logo-${s.id}.webp`), `logo-${s.id}.webp`);
    }
    for (const f of readdirSync(root + "images")) assert.equal(f, f.toLowerCase(), f);
});

test("всяко училище се намира при филтриране по собствения си вид (бъг с Трета ПМГ)", () => {
    for (const s of data.schools) {
        assert.ok(ids(filterSchools(data.schools, { type: s.type })).includes(s.id), s.id);
    }
    assert.deepEqual(ids(filterSchools(data.schools, { type: "math" })), ["mg", "third-pmg"]);
    assert.equal(data.schools.find(s => s.id === "third-pmg").typeName, "Природоматематическа гимназия");
    assert.equal(data.schools.find(s => s.id === "mg").typeName, "Математическа гимназия");
});

test("търсене по съкращения", () => {
    assert.deepEqual(ids(filterSchools(data.schools, { query: "ВТГ" })), ["trade"]);
    assert.deepEqual(ids(filterSchools(data.schools, { query: "3. ПМГ" })), ["third-pmg"]);
    assert.deepEqual(ids(filterSchools(data.schools, { query: "ег" })).sort(), ["first-language", "fourth-language", "yoan"]);
    assert.deepEqual(ids(filterSchools(data.schools, { query: "Пета езикова" })), ["yoan"]);
    assert.ok(ids(filterSchools(data.schools, { query: "мг" })).includes("mg"));
});

test("скритите имена (aliases) се търсят, но не се показват в текста на училището", () => {
    assert.deepEqual(ids(filterSchools(data.schools, { query: "Сендов" })), ["computer"]);
    assert.deepEqual(ids(filterSchools(data.schools, { query: "сендов компютърно" })), ["computer"]);
    const computer = data.schools.find(s => s.id === "computer");
    const visible = [computer.name, computer.description, computer.typeName, ...computer.specialties].join(" ");
    assert.ok(!/сендов/i.test(visible), "псевдонимът не е част от видимите текстове");
});

test("търсене с няколко думи в произволен ред, без значение от кавички", () => {
    assert.deepEqual(ids(filterSchools(data.schools, { query: "пушкин езиково" })), ["pushkin"]);
    assert.deepEqual(ids(filterSchools(data.schools, { query: "„Яворов“" })), ["yavorov"]);
    assert.equal(filterSchools(data.schools, { query: "несъществуващо" }).length, 0);
    assert.equal(filterSchools(data.schools, { query: "   " }).length, data.schools.length);
});

test("подредба по минимален бал; училищата без данни са накрая", () => {
    const top = sortSchools(data.schools, "top-desc");
    assert.equal(top[0].id, "mg");
    assert.deepEqual(ids(top.slice(-2)).sort(), ["dobri-hristov", "sports"]);

    const entry = sortSchools(data.schools, "entry-asc");
    assert.equal(entry[0].minScores.min, 30);
    assert.deepEqual(ids(entry.slice(-2)).sort(), ["dobri-hristov", "sports"]);

    assert.notEqual(sortSchools(data.schools, "name"), data.schools, "не мутира оригинала");

    // „По подразбиране“ е редът във файла, дори списъкът вече да е подреден по азбука
    const fileOrder = raw.schools.map(s => s.id);
    assert.deepEqual(ids(sortSchools(sortSchools(data.schools, "name"), "default")), fileOrder);
});

test("текстът за бала се генерира от числата", () => {
    const mg = data.schools.find(s => s.id === "mg");
    assert.match(scoreSummary(mg, data.meta), /През 2026 г\. .* между 429,5 и 474,25 т\./);
    const sports = data.schools.find(s => s.id === "sports");
    assert.match(scoreSummary(sports, data.meta), /изпит/);
    for (const s of data.schools) assert.doesNotMatch(scoreSummary(s, data.meta), /\.\./, s.id);
});

test("специалностите се извеждат от паралелките, без език и без повторения", () => {
    assert.deepEqual(programNames([
        { name: "Хотелиерство, разширен английски" }, { name: "Хотелиерство, разширен немски" },
        { name: "Производство на хляб, хлебни и сладкарски изделия, разширен руски" },
        { name: "Геодезия, английски език, дуално обучение" },
        { name: "Профил „Чужди езици“ (немски и английски), интензивен немски" }
    ]), ["Хотелиерство", "Производство на хляб, хлебни и сладкарски изделия", "Геодезия", "Профил „Чужди езици“ (немски и английски)"]);
    for (const s of data.schools) for (const p of s.specialties) assert.doesNotMatch(p, /интензивен|разширен|дуално| език$/, `${s.id}: ${p}`);
});

test("адрес #school-… се разчита безопасно", () => {
    assert.equal(parseSchoolHash("#school-mg"), "mg");
    assert.equal(parseSchoolHash("#school-%E0"), null);
    assert.equal(parseSchoolHash("#calculator"), null);
});

test("prepareData хваща грешки в данните", () => {
    const base = { meta: raw.meta, types: raw.types };
    const school = { id: "x", name: "X", type: "secondary", image: "x", description: "", specialties: ["a"] };
    const { specialties, ...bare } = school;
    assert.throws(() => prepareData({ ...base, schools: [{ ...school, type: "природо-математическа" }] }), /непознат вид/);
    assert.throws(() => prepareData({ ...base, schools: [school, school] }), /Повторено id/);
    assert.throws(() => prepareData({ ...base, schools: [{ ...school, minScores: { min: 5, max: 1 } }] }), /min > max/);
    assert.throws(() => prepareData({ ...base, schools: [{ ...school, imageCredit: { author: "A", license: "CC BY 4.0" } }] }), /imageCredit/);
    assert.throws(() => prepareData({ ...base, schools: [{ ...school, address: "ул. „А“ № 1, Варна" }] }), /addressSource/);
    assert.throws(() => prepareData({ ...base, schools: [{ ...school, address: " ", addressSource: "https://x.bg/" }] }), /address/);
    const withClasses = classes => prepareData({ ...base, schools: [{ ...bare, classes }] });
    assert.throws(() => prepareData({ ...base, schools: [{ ...school, classes: [{ name: "A", minScore: 300 }] }] }), /specialties/);
    assert.throws(() => withClasses([{ name: "A", minScore: 300, weights: { bel: 2, math: 3 } }]), /коефициенти/);
    assert.throws(() => withClasses([{ name: "A" }]), /минимален бал/);
    assert.throws(() => withClasses([{ name: "A", minScore: 300, maxScore: 200 }]), /min > max/);
    assert.throws(() => withClasses([{ name: "A", minScore: 300 }, { name: "A", minScore: 310 }]), /повторено име/);
    assert.throws(() => prepareData({ ...base, schools: [{ ...school, minScores: { min: 1, max: 2 }, classes: [{ name: "A", minScore: 300 }] }] }), /изчислява/);

    const ok = withClasses([{ name: "Информатика", minScore: 310.5 }, { name: "Математика", minScore: 300, maxScore: 420, weights: { bel: 1, math: 3 } }]);
    assert.deepEqual(ok.schools[0].minScores, { min: 300, max: 310.5 });
    assert.deepEqual(ok.schools[0].classes[0], { name: "Информатика", minScore: 310.5, weights: null, certificateSubjects: [], maxScore: null, aptitudeExam: false, source: null, places: null });
    assert.throws(() => withClasses([{ name: "A", minScore: 300, aptitudeExam: true, weights: { bel: 2, math: 2 } }]), /изпит/);

    const withHistory = history => prepareData({ ...base, schools: [{ ...school, history }] });
    assert.throws(() => withHistory([{ year: 2019, classes: [{ name: "A", minScore: 300 }] }]), /meta\.history/);
    assert.throws(() => withHistory([{ year: 2025, classes: [{ name: "A", minScore: 300, maxScore: 200 }] }]), /невалиден бал/);
    assert.throws(() => withHistory([{ year: 2025, classes: [] }]), /няма паралелки/);
    const h = withHistory([{ year: 2024, classes: [{ name: "A", minScore: 300 }] }, { year: 2025, classes: [{ name: "A", minScore: 310 }, { name: "B", minScore: 250 }] }]);
    assert.deepEqual(h.schools[0].history.map(x => [x.year, x.minScores]), [[2025, { min: 250, max: 310 }], [2024, { min: 300, max: 300 }]]);
});

test("предходните години отговарят на архивните справки на РУО (1. класиране 2022–2025)", () => {
    assert.deepEqual(data.meta.history.map(h => h.year), [2025, 2024, 2023, 2022]);
    for (const h of data.meta.history) {
        assert.match(h.url, /^https:\/\/web\.archive\.org\//);
        assert.ok(data.meta.sources.some(s => s.url === h.url), `${h.year}: справката липсва в източниците`);
    }
    const count = year => data.schools.reduce((n, s) => n + (s.history.find(h => h.year === year)?.classes.length ?? 0), 0);
    assert.equal(count(2025), 123);
    assert.equal(count(2024), 120);
    assert.equal(count(2023), 127);
    assert.equal(count(2022), 122);
    for (const s of data.schools.filter(s => s.classes.length)) {
        assert.deepEqual(s.history.map(h => h.year), [2025, 2024, 2023, 2022], s.id);
    }
    const mg = data.schools.find(s => s.id === "mg");
    assert.deepEqual(yearRanges(mg, data.meta), [
        { year: 2026, min: 429.5, max: 474.25 }, { year: 2025, min: 442.5, max: 477.5 }, { year: 2024, min: 464, max: 477 },
        { year: 2023, min: 432.75, max: 471 }, { year: 2022, min: 442.25, max: 493.5 }
    ]);
    const firstLang = data.schools.find(s => s.id === "first-language");
    assert.deepEqual(firstLang.history[0].minScores, { min: 444, max: 452 });
    // Четими имена без съкращенията от справката (ИИЧЕ, профил. предм. …)
    for (const s of data.schools) for (const h of s.history) for (const c of h.classes) {
        assert.doesNotMatch(c.name, /_|ИИЧЕ|РИЧЕ|профил\.|предм/, `${s.id}/${h.year}: ${c.name}`);
    }
    assert.deepEqual(yearRanges(data.schools.find(s => s.id === "sports"), data.meta), []);
});

test("всяка паралелка има формула за бала с източник", () => {
    for (const s of data.schools) {
        for (const c of s.classes) {
            assert.ok(c.weights || c.aptitudeExam, `${s.id}/${c.code}: липсва формула`);
            assert.ok(c.source?.startsWith("https://") || c.source?.startsWith("http://"), `${s.id}/${c.code}: липсва източник`);
            if (c.weights) assert.equal(c.certificateSubjects.length, 2, `${s.id}/${c.code}: нужни са два предмета`);
        }
    }
});

test("паралелките отговарят на справката на РУО (1. класиране 2026)", () => {
    const total = data.schools.reduce((n, s) => n + s.classes.length, 0);
    assert.equal(total, 139);
    const ranges = {
        "mg": [429.5, 474.25], "first-language": [442, 444], "fourth-language": [364.5, 438], "pushkin": [337, 356],
        "third-pmg": [366, 428.5], "trade": [361, 417], "tourism": [205, 279], "technical": [172, 270.5],
        "electrical": [50, 162], "textile": [89, 239.5], "forest": [50, 86], "maritime": [30, 162],
        "construction": [60, 192], "computer": [389.5, 438], "yavorov": [30, 114.5], "karavelov": [78, 117],
        "bozveli": [70.5, 112.5], "yoan": [357.5, 424], "preslavski": [327.5, 379.25], "bogorov": [314, 344.5],
        "mendeleev": [180.5, 296.5], "nayden-gerov": [305.75, 312.25], "geo-milev": [303.75, 321.5],
        "debelyanov": [291, 294.75], "elin-pelin": [124, 124]
    };
    for (const [id, [min, max]] of Object.entries(ranges)) {
        assert.deepEqual(data.schools.find(s => s.id === id).minScores, { min, max }, id);
    }
    const mg = data.schools.find(s => s.id === "mg");
    assert.equal(mg.classes[0].minScore, 474.25, "подредени от най-висок минимум");
    assert.match(mg.classes[0].name, /Математически.*интензивен английски/);
});

test("търсенето намира паралелки по име", () => {
    assert.deepEqual(ids(filterSchools(data.schools, { query: "роботика" })).sort(), ["computer", "technical"]);
    assert.deepEqual(ids(filterSchools(data.schools, { query: "киберсигурност" })), ["bogorov"]);
});

test("normalizeText", () => {
    assert.equal(normalizeText("  СУ „Пейо К. Яворов“ "), "су пейо к яворов");
});

test("няма думи със смесени латински и кирилски букви в текстовете", () => {
    const files = ["index.html", "data/schools.json", "js/app.js", "js/calc.js", "js/schools.js", "js/dates.js", "js/exams.js", "js/ics.js", "js/private.js", "js/map.js", "data/map.json"];
    const mixed = /[A-Za-z]+[А-Яа-яЁё]|[А-Яа-яЁё]+[A-Za-z]/;
    for (const file of files) {
        readFileSync(root + file, "utf8").split("\n").forEach((line, i) => {
            for (const word of line.split(/[^A-Za-zА-Яа-яЁё]+/)) {
                assert.ok(!mixed.test(word), `${file}:${i + 1}: „${word}“`);
            }
        });
    }
});

test("калкулаторът взема коефициентите от училището или паралелката", () => {
    const byId = id => data.schools.find(s => s.id === id);
    // МГ: всички паралелки са 1 × БЕЛ + 3 × мат.
    const mg = formulaDefaults(byId("mg"));
    assert.equal(mg.scope, "school");
    assert.equal(mg.weightsId, "1-3");
    // Паралелка – нейните коефициенти и предмети.
    const cls = byId("mg").classes[0];
    const d = formulaDefaults(byId("mg"), cls);
    assert.equal(d.scope, "class");
    assert.deepEqual(d.subjects, cls.certificateSubjects);
    // ПГКМКС: различни по паралелки – най-честите и списък с вариантите.
    const computer = formulaDefaults(byId("computer"));
    assert.equal(computer.scope, "mixed");
    assert.ok(computer.variants.length > 1);
    assert.equal(computer.weightsId, computer.variants[0].id);
    // Паралелка с изпит и училище без паралелки.
    assert.equal(formulaDefaults(byId("karavelov"), byId("karavelov").classes.find(c => c.aptitudeExam)).scope, "aptitude");
    assert.equal(formulaDefaults(byId("sports")), null);
});

test("всички училища имат адрес с източник", () => {
    const missing = data.schools.filter(s => !s.address).map(s => s.id);
    assert.deepEqual(missing, []);
    for (const s of data.schools.filter(s => s.address)) {
        assert.match(s.address, /Варна$/, s.id);
        assert.match(s.addressSource, /^https?:\/\//, s.id);
    }
    const mg = data.schools.find(s => s.id === "mg");
    assert.ok(mapsUrl(mg).startsWith("https://www.google.com/maps/search/?api=1&query="));
    assert.ok(decodeURIComponent(mapsUrl(mg)).includes("алея „Академик Никола Обрешков“"));
    assert.equal(mapsUrl({ name: "X", address: null }), null);
});

test("филтър по минимален бал: поне една паралелка до толкова; без балове отпадат", () => {
    const list = filterSchools(data.schools, { maxScore: 300 });
    assert.ok(list.length > 0 && list.every(s => s.minScores.min <= 300));
    assert.ok(ids(list).includes("debelyanov") && !ids(list).includes("mg") && !ids(list).includes("sports"));
    assert.deepEqual(ids(filterSchools(data.schools, { maxScore: 430, type: "math" })), ["mg", "third-pmg"]);
    assert.deepEqual(ids(filterSchools(data.schools, { maxScore: 400, type: "math" })), ["third-pmg"]);
    assert.equal(filterSchools(data.schools, { maxScore: null }).length, data.schools.length);
});

test("скалата на графиката обхваща всички балове и поне 100 точки", () => {
    for (const s of data.schools.filter(s => s.minScores)) {
        const ranges = yearRanges(s, data.meta);
        const { lo, hi, ticks } = chartScale(ranges);
        assert.ok(lo >= 0 && hi <= 500 && hi - lo >= 100, s.id);
        assert.ok(ranges.every(r => r.min >= lo && r.max <= hi), s.id);
        assert.ok(ticks[0] === lo && ticks.at(-1) === hi && ticks.length >= 3 && ticks.length <= 6, `${s.id} ${ticks}`);
    }
    assert.deepEqual(chartScale([{ min: 490, max: 495 }]), { lo: 400, hi: 500, ticks: [400, 425, 450, 475, 500] });
});

test("местата отговарят на план-приема за 2026/2027 г.", () => {
    const expected = {
        mg: [208, 8], "first-language": [234, 9], "fourth-language": [216, 9], pushkin: [104, 4], "third-pmg": [130, 5],
        trade: [130, 5], tourism: [234, 9], technical: [260, 10], electrical: [208, 8], textile: [130, 5], forest: [104, 4],
        maritime: [182, 7], construction: [234, 9], computer: [104, 4], yavorov: [78, 3], karavelov: [52, 2], bozveli: [78, 3],
        yoan: [182, 7], preslavski: [182, 7], bogorov: [156, 6], mendeleev: [130, 5], "nayden-gerov": [52, 2],
        "geo-milev": [52, 2], debelyanov: [52, 2], "elin-pelin": [26, 1]
    };
    const actual = Object.fromEntries(data.schools.filter(s => s.places).map(s => [s.id, [s.places, schoolGroups(s)]]));
    assert.deepEqual(actual, expected);
    for (const c of data.schools.flatMap(s => s.classes)) {
        assert.ok(classGroups(c.places) === 0.5 || Number.isInteger(classGroups(c.places)), `${c.name}: ${c.places}`);
    }
    assert.equal(formatPlaces(52), "52 места (2 класа)");
    assert.equal(formatPlaces(48), "48 места (2 класа)");
    assert.equal(formatPlaces(26), "26 места (1 клас)");
    assert.equal(formatPlaces(13), "13 места (половин клас)");
});
