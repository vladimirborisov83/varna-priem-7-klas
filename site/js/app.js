import {
    MAX_SCORE, GRADES, WEIGHT_PRESETS, EDGE_MARGIN,
    computeScore, assessAgainstMinimum, assessAgainstRange, formatPoints, formatRange
} from "./calc.js";
import {
    prepareData, filterSchools, sortSchools, SORT_MODES, scoreSummary, scoreBadge, parseSchoolHash, formulaDefaults,
    yearRanges
} from "./schools.js";

const DATA_URL = "data/schools.json";
const STORE_KEY = "varna-calc-v2";

const $ = id => document.getElementById(id);

/** Създава елемент; текстът винаги е textContent (никога innerHTML). */
function el(tag, className, text) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text != null) e.textContent = text;
    return e;
}

function externalLink(href, text, className) {
    const a = el("a", className, text);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
}

let data;          // { meta, types, schools }
let schoolsById;   // Map id → училище

/* ---------- Снимки ---------- */

function imagePlaceholder(school) {
    const ph = el("div", "image-placeholder", school.name);
    ph.setAttribute("role", "img");
    ph.setAttribute("aria-label", "Няма снимка на " + school.name);
    return ph;
}

function schoolImage(school, sizes) {
    if (!school.image) return imagePlaceholder(school);
    const img = el("img", "school-image");
    img.src = `images/${school.image}-600.jpg`;
    img.srcset = `images/${school.image}-600.jpg 600w, images/${school.image}-1200.jpg 1200w`;
    img.sizes = sizes;
    img.alt = "Сградата на " + school.name;
    img.loading = "lazy";
    img.decoding = "async";
    img.width = 600;
    img.height = 338;
    img.addEventListener("error", () => img.replaceWith(imagePlaceholder(school)), { once: true });
    return img;
}

/* ---------- Списък с училища ---------- */

const grid = $("school-grid");
const searchInput = $("search");
const typeFilter = $("type-filter");
const sortSelect = $("sort");
const resultsCount = $("results-count");

function schoolCard(school) {
    const card = el("article", "school-card");
    const content = el("div", "school-content");

    const meta = el("div", "school-meta");
    meta.append(el("span", "school-type", school.typeName));
    const badge = scoreBadge(school);
    if (badge) {
        const b = el("span", "badge", badge);
        b.title = `Минимални балове ${data.meta.minScores.year} г., ${data.meta.minScores.round}. класиране`;
        meta.append(b);
    } else if (school.aptitudeExam) {
        meta.append(el("span", "badge", "с изпит"));
    }

    const actions = el("div", "card-actions");
    const more = el("button", "button button-primary", "Повече информация");
    more.type = "button";
    more.setAttribute("aria-label", "Повече информация за " + school.name);
    more.addEventListener("click", () => openSchool(school.id));
    actions.append(more);
    if (school.website) actions.append(externalLink(school.website, "Официален сайт", "button button-secondary"));

    content.append(meta, el("h3", null, school.name), el("p", "school-summary", school.description), actions);
    card.append(schoolImage(school, "(max-width: 600px) 100vw, 300px"), content);
    return card;
}

function renderSchools() {
    const list = sortSchools(
        filterSchools(data.schools, { query: searchInput.value, type: typeFilter.value }),
        sortSelect.value
    );
    if (list.length) {
        grid.replaceChildren(...list.map(schoolCard));
    } else {
        grid.replaceChildren(el("p", "empty-state", "Няма намерени училища. Опитай с друга дума или изчисти филтрите."));
    }
    resultsCount.textContent = `Показани: ${list.length} от ${data.schools.length} училища.`;
}

/* ---------- Прозорец с детайли ---------- */

const dialog = $("school-dialog");
const dialogTitle = $("dialog-title");
const dialogBody = $("dialog-body");

function detail(heading, content) {
    const section = el("section", "detail");
    section.append(el("h3", null, heading), typeof content === "string" ? el("p", null, content) : content);
    return section;
}

/* Таблица с паралелките: бал на последния и на първия приет. */
function classTable(school) {
    const { year, round } = data.meta.minScores;
    const section = el("section", "detail");
    section.append(el("h3", null, `Паралелки и балове на приетите – ${round}. класиране ${year} г.`));
    section.append(scoresTable(school.classes, { formulas: true }),
        el("p", "hint", "Мин. е балът на последния приет, макс. – на първия. Не са гаранция за следващата година."));

    const sources = [...new Set(school.classes.map(c => c.source).filter(Boolean))];
    if (sources.length) {
        const p = el("p", "hint", "Формулите за бала са от: ");
        sources.forEach((url, i) => {
            if (i) p.append(", ");
            p.append(externalLink(url, new URL(url).hostname.replace(/^www\./, "")));
        });
        section.append(p);
    }
    return section;
}

/* Таблица паралелка / мин. / макс.; с formulas – и формулата за бала под името. */
function scoresTable(classes, { formulas = false } = {}) {
    const wrap = el("div", "table-wrap");
    const table = el("table", "class-table");
    const head = el("tr");
    for (const [text, cls] of [["Паралелка", null], ["Мин.", "num"], ["Макс.", "num"]]) {
        const th = el("th", cls, text);
        th.scope = "col";
        head.append(th);
    }
    const tbody = el("tbody");
    for (const c of classes) {
        const tr = el("tr");
        const name = el("th", null, c.name);
        name.scope = "row";
        name.title = `Официално: ${c.officialName ?? c.name}${c.code ? ` (код ${c.code})` : ""}`;
        const formula = formulas ? classFormula(c) : "";
        if (formula) name.append(el("span", "class-formula", formula));
        tr.append(name, el("td", "num", formatPoints(c.minScore)), el("td", "num", c.maxScore != null ? formatPoints(c.maxScore) : "–"));
        tbody.append(tr);
    }
    const thead = el("thead");
    thead.append(head);
    table.append(thead, tbody);
    wrap.append(table);
    return wrap;
}

/* Минималните балове по години + разгъваеми таблици с паралелките от предходните години. */
function historySection(school) {
    const section = el("section", "detail year-history");
    section.append(el("h3", null, "Минимален бал по години"));
    const list = el("ul", "year-ranges");
    for (const r of yearRanges(school, data.meta)) {
        const li = el("li");
        li.append(el("span", "year", `${r.year} г.`), el("span", "range", `${formatRange(r)} т.`));
        list.append(li);
    }
    section.append(list);

    const sources = new Map((data.meta.history ?? []).map(h => [h.year, h]));
    for (const h of school.history) {
        const box = el("details", "year-classes");
        box.append(el("summary", null, `Паралелки през ${h.year} г. (${h.classes.length})`), scoresTable(h.classes));
        const src = sources.get(h.year);
        if (src?.url) {
            const p = el("p", "hint", `${src.round}. класиране, справка на РУО – Варна: `);
            p.append(externalLink(src.url, "архивно копие"));
            box.append(p);
        }
        section.append(box);
    }
    section.append(el("p", "hint", "Паралелките и специалностите се променят от година на година, затова сравнявай по профил или специалност, а не по точното име."));
    return section;
}

/* „НВО: 1 × БЕЛ + 3 × мат.; свидетелство: математика и ИТ“ – само за въведените данни. */
function classFormula(c) {
    if (c.aptitudeExam) return "Балът включва изпит за проверка на способностите.";
    const parts = [];
    if (c.weights) parts.push(`НВО: ${c.weights.bel} × БЕЛ + ${c.weights.math} × мат.`);
    if (c.certificateSubjects.length === 2) parts.push(`свидетелство: ${c.certificateSubjects.join(" и ").toLocaleLowerCase("bg")}`);
    return parts.join("; ");
}

function openSchool(id, { updateHash = true } = {}) {
    const school = schoolsById.get(id);
    if (!school) return;

    dialogTitle.textContent = school.name;

    const scoreCard = el("div", "score-card");
    scoreCard.append(
        el("div", "label", `Минимален бал ${data.meta.minScores.year} г.`),
        el("div", "value", school.minScores ? formatRange(school.minScores) : school.aptitudeExam ? "с изпит" : "няма данни"),
        el("div", "caption", school.minScores ? "точки, от най-достъпната до най-силната паралелка" : "виж условията на училището")
    );
    const specialtyCard = el("div", "specialty-card");
    const ul = el("ul");
    ul.append(...school.specialties.map(s => el("li", null, s)));
    specialtyCard.append(el("h3", null, "Специалности и профили"), ul);
    const highlights = el("div", "highlights");
    highlights.append(scoreCard, specialtyCard);

    const actions = el("div", "dialog-actions");
    const calcBtn = el("button", "button button-primary", "Изчисли бала си за това училище");
    calcBtn.type = "button";
    calcBtn.addEventListener("click", () => {
        dialog.close();
        selectCalcSchool(school.id);
        $("calculator").scrollIntoView();
        $("calc-bel").focus({ preventScroll: true });
    });
    actions.append(calcBtn);
    if (school.website) actions.append(externalLink(school.website, "Официален сайт", "button button-secondary"));

    const credit = [];
    if (school.imageCredit) {
        const { author, license, licenseUrl, url } = school.imageCredit;
        const p = el("p", "image-credit", `Снимка: ${author}, `);
        if (license) p.append(externalLink(licenseUrl, license), document.createTextNode(", "));
        p.append(externalLink(url, "източник"));
        credit.push(p);
    }

    dialogBody.replaceChildren(
        schoolImage(school, "(max-width: 780px) 100vw, 760px"),
        ...credit,
        el("p", "muted", school.typeName),
        detail("За училището", school.description),
        highlights,
        ...(school.classes.length ? [classTable(school)] : []),
        ...(school.history.length ? [historySection(school)] : []),
        detail("Прием след 7. клас", school.admission),
        detail("За бала", scoreSummary(school, data.meta)),
        actions
    );

    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    if (updateHash) history.replaceState(null, "", "#school-" + encodeURIComponent(school.id));
}

function syncDialogWithHash() {
    const id = parseSchoolHash(location.hash);
    if (id && schoolsById.has(id)) openSchool(id, { updateHash: false });
    else if (dialog.open) dialog.close();
}

dialog.addEventListener("close", () => {
    if (location.hash.startsWith("#school-")) history.replaceState(null, "", location.pathname + location.search);
});
// Клик върху затъмнения фон затваря прозореца.
dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
$("dialog-close").addEventListener("click", () => dialog.close());

/* ---------- Калкулатор ---------- */

const form = $("calc-form");
const f = {
    school: $("calc-school"), cls: $("calc-class"), classField: $("calc-class-field"),
    weights: $("calc-weights"), bel: $("calc-bel"), math: $("calc-math"),
    grade1: $("calc-grade1"), grade2: $("calc-grade2"),
    grade1Label: $("calc-grade1-label"), grade2Label: $("calc-grade2-label"),
    weightsHint: $("calc-weights-hint")
};
const DEFAULT_WEIGHTS_HINT = f.weightsHint.textContent;
const result = $("calc-result");

const option = (value, text) => { const o = el("option", null, text); o.value = value; return o; };

function fillStaticOptions() {
    f.weights.append(...WEIGHT_PRESETS.map(p => option(p.id, p.label)));
    for (const sel of [f.grade1, f.grade2]) sel.append(...GRADES.map(g => option(String(g.value), g.label)));
    f.school.append(...data.schools.map(s => option(s.id, s.name)));
}

function currentSchool() { return schoolsById.get(f.school.value) ?? null; }
function currentClass() {
    const s = currentSchool();
    return s && f.cls.value !== "" ? s.classes[Number(f.cls.value)] ?? null : null;
}

/* Попълва паралелките на избраното училище (ако има въведени). */
function updateClassField() {
    const school = currentSchool();
    const classes = school?.classes ?? [];
    f.cls.replaceChildren(option("", "Не съм избрал(а) – сравни с всички паралелки"),
        ...classes.map((c, i) => option(String(i), `${c.name} – мин. ${formatPoints(c.minScore)} т.`)));
    f.classField.hidden = classes.length === 0;
    applyClassDefaults();
}

const weightsText = id => {
    const p = WEIGHT_PRESETS.find(x => x.id === id);
    return `${p.bel} × БЕЛ + ${p.math} × мат.`;
};

/* Задава коефициентите и имената на предметите според училището или паралелката. */
function applyClassDefaults() {
    const d = formulaDefaults(currentSchool(), currentClass());
    const [s1, s2] = d?.subjects ?? [];
    f.grade1Label.textContent = `Оценка от свидетелството – ${s1 ?? "1-ви предмет"}`;
    f.grade2Label.textContent = `Оценка от свидетелството – ${s2 ?? "2-ри предмет"}`;
    if (d?.weightsId) f.weights.value = d.weightsId;
    f.weightsHint.textContent = !d ? DEFAULT_WEIGHTS_HINT
        : d.scope === "aptitude" ? "Балът за тази паралелка включва изпит за проверка на способностите."
        : d.scope === "class" ? `Зададени според план-приема на паралелката: ${weightsText(d.weightsId)}`
        : d.scope === "school" ? `Зададени според план-приема – за всички паралелки на училището: ${weightsText(d.weightsId)}`
        : "Различни по паралелки: " + d.variants.map(v => `${weightsText(v.id)} (${v.count} пар.)`).join("; ") +
          ". Зададени са най-честите – избери паралелка за точния бал.";
}

function selectCalcSchool(id) {
    f.school.value = id;
    updateClassField();
    clearResult();
    saveForm();
}

function clearResult() {
    result.replaceChildren();
    for (const e of form.elements) e.removeAttribute?.("aria-invalid");
}

function showError(field, message) {
    field.setAttribute("aria-invalid", "true");
    field.focus();
    result.replaceChildren(el("p", "notice notice-error", message));
}

/* Приема „88,5“ и „88.5“ (до две цифри след запетаята); всичко друго е NaN. */
function readNumber(input) {
    const v = input.value.trim();
    return /^\d{1,3}([.,]\d{1,2})?$/.test(v) ? Number(v.replace(",", ".")) : NaN;
}

function calculate() {
    clearResult();
    const school = currentSchool();
    if (!school) return showError(f.school, "Избери училище.");
    if (school.aptitudeExam) {
        result.replaceChildren(el("p", "notice notice-info",
            `Балът в ${school.name} включва изпит за проверка на способностите, затова не може да се изчисли тук. ` +
            "Провери формулата и датите на изпита в обявата на училището."));
        return;
    }

    const selected = currentClass();
    if (selected?.aptitudeExam) {
        result.replaceChildren(el("p", "notice notice-info",
            "Балът за тази паралелка включва изпит за проверка на способностите, затова не може да се изчисли тук. " +
            `Минималният бал през ${data.meta.minScores.year} г. е ${formatPoints(selected.minScore)} т. Провери формулата и датите на изпита в обявата на училището.`));
        return;
    }

    const bel = readNumber(f.bel), math = readNumber(f.math);
    if (!(bel >= 0 && bel <= 100)) return showError(f.bel, "Резултатът от НВО по БЕЛ трябва да е число от 0 до 100.");
    if (!(math >= 0 && math <= 100)) return showError(f.math, "Резултатът от НВО по математика трябва да е число от 0 до 100.");
    if (!f.grade1.value) return showError(f.grade1, "Избери първата оценка от свидетелството.");
    if (!f.grade2.value) return showError(f.grade2, "Избери втората оценка от свидетелството.");

    const preset = WEIGHT_PRESETS.find(p => p.id === f.weights.value);
    const grade1 = Number(f.grade1.value), grade2 = Number(f.grade2.value);
    const score = computeScore({ bel, math, grade1, grade2 }, preset);
    const points = g => GRADES.find(x => x.value === g).points;

    const out = [
        el("p", "result-total", `${formatPoints(score.total)} от ${MAX_SCORE} т.`),
        el("p", "result-breakdown",
            `НВО: ${formatPoints(bel)} × ${preset.bel} + ${formatPoints(math)} × ${preset.math} = ${formatPoints(score.nvo)} т.; ` +
            `свидетелство: ${points(grade1)} + ${points(grade2)} = ${score.certificate} т.`)
    ];

    const cls = currentClass();
    const year = data.meta.minScores.year;
    if (cls) {
        out.push(verdictForClass(score.total, cls));
        if (cls.maxScore != null) {
            out.push(rangeViz(score.total, { min: cls.minScore, max: cls.maxScore },
                `Оцветено: баловете на приетите в паралелката през ${year} г. (${formatRange({ min: cls.minScore, max: cls.maxScore })} т.); чертичката е твоят бал (${formatPoints(score.total)} т.).`));
        }
        if (!cls.weights) {
            out.push(el("p", "hint", "Коефициентите на НВО за тази паралелка не са в данните. Провери ги в план-приема и ги избери по-горе – могат да променят бала с десетки точки."));
        }
    } else if (school.minScores) {
        out.push(verdictForRange(score.total, school), rangeViz(score.total, school.minScores,
            `Оцветено: минималните балове на паралелките през ${year} г. (${formatRange(school.minScores)} т.); чертичката е твоят бал (${formatPoints(score.total)} т.).`));
        if (formulaDefaults(school)?.scope === "mixed") {
            out.push(el("p", "hint", "Коефициентите в това училище са различни по паралелки – избери паралелка по-горе, за да се изчисли точният бал."));
        } else if (school.classes.length) {
            out.push(el("p", "hint", "За по-точно сравнение избери паралелка по-горе."));
        }
    } else {
        out.push(el("p", "verdict verdict-within", "За това училище няма въведени минимални балове за сравнение."));
    }
    result.replaceChildren(...out);
}

function verdict(level, label, text) {
    const p = el("p", `verdict verdict-${level}`);
    p.append(el("span", "verdict-label", label), document.createTextNode(text));
    return p;
}

function verdictForClass(total, cls) {
    const year = data.meta.minScores.year;
    const { level, diff } = assessAgainstMinimum(total, cls.minScore);
    const min = formatPoints(cls.minScore);
    const d = formatPoints(Math.abs(diff));
    const of = `минималния бал на паралелката през ${year} г. (${min} т.)`;
    if (level === "above") return verdict(level, "Над миналогодишния минимум", `С ${d} т. над ${of}.`);
    if (level === "below") return verdict(level, "Под миналогодишния минимум", `С ${d} т. под ${of}.`);
    return verdict(level, `На ръба (±${EDGE_MARGIN} т.)`, `${diff >= 0 ? "Над" : "Под"} ${of} с ${d} т. Малка промяна в минимума решава.`);
}

function verdictForRange(total, school) {
    const year = data.meta.minScores.year;
    const { min, max } = school.minScores;
    const { level } = assessAgainstRange(total, min, max);
    const fmt = n => formatPoints(Math.abs(n));
    switch (level) {
        case "above":
            return verdict(level, "Над минимума на всички паралелки",
                `С ${fmt(total - max)} т. над минимума дори на най-силната паралелка през ${year} г. (${formatPoints(max)} т.).`);
        case "below":
            return verdict(level, "Под минимума на всички паралелки",
                `До минимума на най-достъпната паралелка през ${year} г. (${formatPoints(min)} т.) не достигат ${fmt(min - total)} т.`);
        case "edge":
            return verdict(level, `На ръба (±${EDGE_MARGIN} т.)`,
                `${total >= min ? "Над" : "Под"} минимума на най-достъпната паралелка през ${year} г. (${formatPoints(min)} т.) с ${fmt(total - min)} т.`);
        default:
            return verdict(level, "Зависи от паралелката", total >= max
                ? `Над минимума на всички паралелки, но при най-силната (${formatPoints(max)} т.) разликата е само ${fmt(total - max)} т.`
                : `Над минимума на най-достъпната паралелка (${formatPoints(min)} т.) с ${fmt(total - min)} т., но под този на най-силната (${formatPoints(max)} т.) с ${fmt(max - total)} т. Провери минимума на паралелката, която те интересува.`);
    }
}

/* Лента: оцветеният участък е диапазонът (min–max), чертичката е твоят бал. */
function rangeViz(total, { min, max }, caption) {
    const axisMin = Math.max(0, Math.floor((Math.min(min, total) - 20) / 10) * 10);
    const axisMax = Math.min(MAX_SCORE, Math.ceil((Math.max(max, total) + 20) / 10) * 10);
    const pos = v => ((v - axisMin) / (axisMax - axisMin)) * 100;

    const wrap = el("div", "range-viz");
    const track = el("div", "range-track");
    track.setAttribute("aria-hidden", "true");
    const band = el("div", "range-band");
    band.style.left = pos(min) + "%";
    band.style.width = Math.max(pos(max) - pos(min), 1) + "%";
    const marker = el("div", "range-marker");
    marker.style.left = pos(total) + "%";
    track.append(band, marker);

    const labels = el("div", "range-labels");
    labels.setAttribute("aria-hidden", "true");
    labels.append(el("span", null, String(axisMin)), el("span", null, String(axisMax)));

    wrap.append(track, labels, el("p", "range-caption", caption));
    return wrap;
}

/* ---------- Запазване на формата в браузъра ---------- */

const STORED_FIELDS = ["school", "cls", "weights", "bel", "math", "grade1", "grade2"];

function saveForm() {
    try {
        localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(STORED_FIELDS.map(k => [k, f[k].value]))));
    } catch { /* localStorage може да е забранен – формата работи и без него */ }
}

function loadForm() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null"); } catch { return; }
    if (!saved || typeof saved !== "object") return;
    if (schoolsById.has(saved.school)) f.school.value = saved.school;
    updateClassField();
    for (const k of ["cls", "weights", "bel", "math", "grade1", "grade2"]) {
        if (typeof saved[k] !== "string") continue;
        f[k].value = saved[k];
        // Стойност, която вече я няма в падащото меню, става празна; връщаме на подразбиране.
        if (f[k].tagName === "SELECT" && f[k].value !== saved[k]) f[k].selectedIndex = 0;
    }
    applyClassDefaults();
}

form.addEventListener("submit", e => { e.preventDefault(); calculate(); });
form.addEventListener("reset", () => {
    // Изчакваме браузъра да изчисти полетата, после обновяваме зависимите.
    setTimeout(() => { updateClassField(); clearResult(); saveForm(); });
});
form.addEventListener("change", e => {
    if (e.target === f.school) updateClassField();
    if (e.target === f.cls) applyClassDefaults();
    clearResult();   // старият резултат вече не отговаря на въведеното
    saveForm();
});
form.addEventListener("input", saveForm);

/* ---------- Филтри и източници ---------- */

function fillFilters() {
    const used = new Set(data.schools.map(s => s.type));
    typeFilter.append(...data.types.filter(t => used.has(t.id)).map(t => option(t.id, t.plural)));
    sortSelect.append(...SORT_MODES.map(m => option(m.id, m.label)));
}

function fillSources() {
    const { updated, minScores, sources } = data.meta;
    const date = new Date(updated + "T00:00:00").toLocaleDateString("bg-BG", { day: "numeric", month: "long", year: "numeric" });
    $("data-info").textContent =
        `Данните са обновени на ${date}. Баловете са минималните след ${minScores.round}. класиране за ${minScores.year} г. ${minScores.note}`;
    $("source-list").replaceChildren(...sources.map(s => {
        const li = el("li");
        li.append(externalLink(s.url, s.title));
        return li;
    }));
}

searchInput.addEventListener("input", renderSchools);
typeFilter.addEventListener("change", renderSchools);
sortSelect.addEventListener("change", renderSchools);
searchInput.closest("form").addEventListener("submit", e => e.preventDefault());
$("clear-filters").addEventListener("click", () => {
    searchInput.value = "";
    typeFilter.value = "all";
    sortSelect.value = "default";
    renderSchools();
    searchInput.focus();
});

/* ---------- Старт ---------- */

async function init() {
    try {
        // „no-cache“: браузърът винаги пита сървъра дали данните са нови (GitHub Pages ги кешира 10 мин.);
        // ако не са, файлът не се тегли отново.
        const response = await fetch(DATA_URL, { cache: "no-cache" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        data = prepareData(await response.json());
    } catch (err) {
        console.error("Грешка при зареждане на данните:", err);
        resultsCount.textContent = "";
        grid.replaceChildren(el("p", "notice notice-error",
            location.protocol === "file:"
                ? "Данните не могат да се заредят, когато страницата е отворена директно като файл. Отвори я през локален сървър (например Live Server във VS Code)."
                : "Данните за училищата не можаха да се заредят. Опитай да презаредиш страницата."));
        return;
    }
    schoolsById = new Map(data.schools.map(s => [s.id, s]));

    fillFilters();
    fillStaticOptions();
    fillSources();
    loadForm();
    renderSchools();
    syncDialogWithHash();
    window.addEventListener("hashchange", syncDialogWithHash);
}

init();
