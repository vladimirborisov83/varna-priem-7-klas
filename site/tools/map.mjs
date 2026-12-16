// Прави опростената основа на картата (data/map.json) от OpenStreetMap чрез Overpass API.
//   node tools/map.mjs                 – тегли данните и записва файла
//   node tools/map.mjs --cache <папка> – пази свалените отговори и ги ползва повторно
// Пуска се на ръка, само когато основата трябва да се обнови. Данни: © OpenStreetMap contributors, ODbL.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { BOUNDS, MAP_WIDTH, MAP_HEIGHT, project } from "../js/map.js";

const AREA = "43.13,27.78,43.28,28.06";
const QUERIES = {
    coast: `(way[natural=coastline](${AREA});way[natural=water](${AREA});relation[natural=water](${AREA}););`,
    roads: `way[highway~"^(motorway|trunk|primary|secondary|tertiary)$"](${AREA});`,
    places: `(node[place~"suburb|neighbourhood|quarter|village|town|city"](${AREA});nwr[leisure=park][name](${AREA}););`
};
const PARKS = ["Морска градина", "Парк Аспарухово", "Младост", "Парк-музей Владислав Варненчик", "Градска градина", "Парк \"Възраждане\"", "парк Елин Пелин", "Докторска градинка"];
// Име в OpenStreetMap → надпис; за големите квартали се пише само веднъж.
const DISTRICTS = {
    "Център": "Център", "кв. Чайка": "Чайка", "кв. Бриз": "Бриз", "кв. Левски": "Левски", "кв. Изгрев": "Изгрев", "ж.к. Победа": "Победа",
    "кв. Трошево": "Трошево", "ж.к. Младост 2": "Младост", "ж.к. Възраждане 1": "Възраждане", "кв. Кайсиева градина": "Кайсиева градина",
    "кв. Владиславово": "Владиславово", "кв. Аспарухово": "Аспарухово", "кв. Христо Ботев": "Христо Ботев"
};
const PAD = 12;   // малко извън рамката, за да не се виждат краищата

const { values } = parseArgs({ options: { cache: { type: "string" } } });

async function load(name) {
    const file = values.cache && join(values.cache, name + ".json");
    if (file && existsSync(file)) return JSON.parse(readFileSync(file, "utf8")).elements;
    for (let attempt = 1; attempt <= 4; attempt++) {
        const response = await fetch("https://overpass-api.de/api/interpreter", {
            method: "POST",
            headers: { "User-Agent": "school-map-script/1.0" },
            body: new URLSearchParams({ data: `[out:json][timeout:90];${QUERIES[name]}out geom;` })
        });
        if (response.ok) {
            const text = await response.text();
            if (file) { mkdirSync(values.cache, { recursive: true }); writeFileSync(file, text); }
            return JSON.parse(text).elements;
        }
        console.log(`${name}: HTTP ${response.status}, нов опит след 20 секунди`);
        await new Promise(r => setTimeout(r, 20000));
    }
    throw new Error("Overpass не отговаря: " + name);
}

const points = geometry => geometry.map(p => project(p.lat, p.lon));
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

/* Свързва отсечките с общ край. */
function stitch(lines) {
    const rest = lines.map(l => [...l]), out = [];
    while (rest.length) {
        let line = rest.pop();
        for (let i = 0; i < rest.length; i++) {
            const r = rest[i];
            if (same(r[0], line.at(-1))) line = line.concat(r.slice(1));
            else if (same(r.at(-1), line[0])) line = r.concat(line.slice(1));
            else if (same(r.at(-1), line.at(-1))) line = line.concat(r.toReversed().slice(1));
            else if (same(r[0], line[0])) line = r.toReversed().concat(line.slice(1));
            else continue;
            rest.splice(i, 1);
            i = -1;
        }
        out.push(line);
    }
    return out;
}

/* Рамер – Дъглас – Пойкер: маха точките, които не личат. */
function simplify(line, tolerance) {
    if (line.length < 3) return line;
    const [a, b] = [line[0], line.at(-1)];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let index = 0, max = 0;
    for (let i = 1; i < line.length - 1; i++) {
        const [x, y] = line[i];
        const d = length ? Math.abs((b[0] - a[0]) * (a[1] - y) - (a[0] - x) * (b[1] - a[1])) / length : Math.hypot(x - a[0], y - a[1]);
        if (d > max) { max = d; index = i; }
    }
    if (max <= tolerance) return [a, b];
    return [...simplify(line.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(line.slice(index), tolerance)];
}

/* Сатърланд – Ходжман: частта от многоъгълника в рамката. */
function clip(polygon) {
    const edges = [
        [0, -PAD, 1], [0, MAP_WIDTH + PAD, -1], [1, -PAD, 1], [1, MAP_HEIGHT + PAD, -1]
    ];
    return edges.reduce((poly, [axis, limit, sign]) => {
        const inside = p => (p[axis] - limit) * sign >= 0;
        return poly.flatMap((p, i) => {
            const prev = poly.at(i - 1);
            const t = (limit - prev[axis]) / (p[axis] - prev[axis]);
            const cross = [prev[0] + (p[0] - prev[0]) * t, prev[1] + (p[1] - prev[1]) * t];
            if (inside(p)) return inside(prev) ? [p] : [cross, p];
            return inside(prev) ? [cross] : [];
        });
    }, polygon);
}

const visible = ([x, y]) => x >= -PAD && x <= MAP_WIDTH + PAD && y >= -PAD && y <= MAP_HEIGHT + PAD;

/* Частите от линията, които минават през рамката. */
function visibleParts(line) {
    const parts = [];
    let part = null;
    line.forEach((p, i) => {
        if (visible(p) || (line[i + 1] && visible(line[i + 1])) || (i && visible(line[i - 1]))) (part ??= []).push(p);
        else if (part) { parts.push(part); part = null; }
    });
    if (part) parts.push(part);
    return parts.filter(l => l.length > 1);
}

const round = n => String(Math.round(n * 10) / 10);
const path = (lines, close = false) => lines.filter(l => l.length > 1)
    .map(l => "M" + l.map(p => p.map(round).join(" ")).join("L") + (close ? "Z" : "")).join("");
const polygons = (list, tolerance = 0.5) => path(list.map(p => simplify(clip(p), tolerance)).filter(p => p.length > 3), true);

const coast = await load("coast"), roads = await load("roads"), places = await load("places");

// Сушата е вляво от бреговата линия; морето е между нея и източния край.
const shore = stitch(coast.filter(e => e.tags.natural === "coastline").map(e => points(e.geometry)));
if (shore.length !== 1) throw new Error(`Бреговата линия е на ${shore.length} части – очаква се една непрекъсната`);
const [south, north] = [shore[0][0], shore[0].at(-1)];
if (south[1] < north[1]) throw new Error("Бреговата линия е в обратна посока");
const east = Math.max(MAP_WIDTH, north[0], south[0]) + 500;
const sea = [...shore[0], [east, north[1]], [east, south[1] + 50], [south[0], south[1] + 50]];
const lake = coast.find(e => e.type === "relation" && e.tags.name === "Варненско езеро");
const ring = role => stitch(lake.members.filter(m => m.role === role && m.geometry).map(m => points(m.geometry)));

const byName = name => places.find(e => e.tags.leisure && e.tags.name === name && e.geometry);
const roadLines = kinds => {
    const groups = Map.groupBy(roads.filter(e => kinds.includes(e.tags.highway)), e => e.tags.name ?? e.tags.ref ?? "");
    return path([...groups.values()].flatMap(ways => stitch(ways.map(w => points(w.geometry)))).flatMap(visibleParts).map(l => simplify(l, 0.7)));
};

const label = (text, lat, lon, kind) => {
    const [x, y] = project(lat, lon).map(Math.round);
    return { text, x, y, kind };
};

const map = {
    source: "© OpenStreetMap contributors, ODbL – https://www.openstreetmap.org/copyright",
    bounds: BOUNDS,
    water: polygons([sea, ...ring("outer")]),
    islands: polygons(ring("inner")),
    parks: polygons(PARKS.map(byName).filter(Boolean).map(e => points(e.geometry))),
    mainRoads: roadLines(["motorway", "trunk", "primary"]),
    roads: roadLines(["secondary", "tertiary"]),
    labels: [
        ...Object.entries(DISTRICTS).map(([name, text]) => {
            const p = places.find(e => e.tags.place && e.tags.name === name);
            if (!p) throw new Error("Липсва квартал: " + name);
            return label(text, p.lat, p.lon, "district");
        }),
        label("Черно море", 43.196, 27.953, "water"),
        label("Варненско езеро", 43.1925, 27.858, "water"),
        label("Морска градина", 43.2075, 27.9405, "park")
    ]
};
const json = JSON.stringify(map, null, 1) + "\n";
writeFileSync(new URL("../data/map.json", import.meta.url), json);
console.log(`data/map.json: ${Math.round(json.length / 1024)} KB`);
