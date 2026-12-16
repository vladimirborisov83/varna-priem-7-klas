import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareData } from "../js/schools.js";
import { BOUNDS, MAP_WIDTH, MAP_HEIGHT, MAP_VIEWS, project, inView, spread, placeLabel } from "../js/map.js";

const json = path => JSON.parse(readFileSync(new URL("../" + path, import.meta.url), "utf8"));
const raw = json("data/schools.json");
const schools = prepareData(raw).schools;
const map = json("data/map.json");
const place = id => { const { lat, lon } = schools.find(s => s.id === id).location; return project(lat, lon); };

test("краищата на картата и една и съща скала в двете посоки", () => {
    assert.deepEqual(project(BOUNDS.north, BOUNDS.west).map(Math.round), [0, 0]);
    assert.deepEqual(project(BOUNDS.south, BOUNDS.east).map(Math.round), [MAP_WIDTH, MAP_HEIGHT]);
    // 1 км на север и 1 км на изток трябва да са еднакви на картата
    const [x0, y0] = project(43.21, 27.9);
    const north = y0 - project(43.21 + 1 / 111.1, 27.9)[1];
    const eastward = project(43.21, 27.9 + 1 / (111.32 * Math.cos(43.21 * Math.PI / 180)))[0] - x0;
    assert.ok(Math.abs(north / eastward - 1) < 0.01);
});

test("всяко училище има място на картата, без повторения", () => {
    for (const s of schools) {
        assert.ok(s.location, s.id);
        assert.ok(inView(MAP_VIEWS[0], place(s.id)), s.id + " е извън картата");
        assert.ok(MAP_VIEWS.slice(1).some(v => inView(v, place(s.id))), s.id + " не е в никой близък изглед");
    }
    assert.equal(new Set(schools.map(s => place(s.id).join())).size, schools.length);
    assert.deepEqual(schools.filter(s => s.location.approximate).map(s => s.id).sort(), ["computer", "yoan"]);
});

test("взаимно разположение: Аспарухово е на юг, Чайка – на изток от центъра", () => {
    assert.ok(place("karavelov")[1] > place("trade")[1]);
    assert.ok(place("mg")[0] > place("trade")[0]);
    assert.ok(place("yavorov")[0] < place("construction")[0]);
});

test("невалидно място се отхвърля", () => {
    const copy = structuredClone(raw);
    copy.schools[0].location = { lat: "43" };
    assert.throws(() => prepareData(copy), /location/);
});

test("знаците не се застъпват и остават в рамката", () => {
    for (const width of [320, 700, 1100]) {
        for (const v of MAP_VIEWS) {
            const k = width / v.width, h = v.height * k;
            const points = schools.map(s => place(s.id)).filter(p => inView(v, p)).map(([x, y]) => [(x - v.x) * k, (y - v.y) * k]);
            const out = spread(points, 31, width, h, 17);
            out.forEach((p, i) => {
                assert.ok(p[0] >= 17 && p[0] <= width - 17 && p[1] >= 17 && p[1] <= h - 17);
                for (const q of out.slice(i + 1)) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > 28, `${v.id}, ${width}px`);
            });
        }
    }
    assert.ok(spread([[50, 50], [50, 50]], 30, 100, 100).every(p => p.every(Number.isFinite)));
});

test("основата е за същата рамка като кода", () => {
    assert.deepEqual(map.bounds, BOUNDS);   // иначе: node tools/map.mjs
    for (const key of ["water", "parks", "roads", "mainRoads"]) assert.match(map[key], /^M[-\d. MLZ]+$/, key);
    assert.match(map.source, /OpenStreetMap/);
});

test("надпис: мести се от заето място, а без свободно се пропуска", () => {
    const taken = [];
    assert.deepEqual(placeLabel([100, 100], 60, 12, taken, 200, 200), [100, 100]);
    const second = placeLabel([100, 100], 60, 12, taken, 200, 200);          // същото място: над първия
    assert.ok(second && Math.abs(second[1] - 100) > 12 * 1.3);
    assert.equal(placeLabel([100, 100], 60, 12, [[0, 0, 200, 200]], 200, 200), null);
    assert.equal(placeLabel([10, 100], 60, 12, [], 200, 200), null);         // излиза от картата
});
