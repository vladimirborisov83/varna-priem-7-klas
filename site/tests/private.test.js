import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { prepareData } from "../js/schools.js";
import { phoneHref, preparePrivateSchools } from "../js/private.js";

const raw = JSON.parse(readFileSync(new URL("../data/schools.json", import.meta.url), "utf8"));
const list = prepareData(raw).privateSchools;

test("шестте частни училища с потвърден прием в 8-ми клас, по азбучен ред", () => {
    assert.equal(list.schools.length, 6);
    const names = list.schools.map(s => s.name);
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, "bg")));
    const stateIds = new Set(raw.schools.map(s => s.id));
    assert.ok(list.schools.every(s => !stateIds.has(s.id)));
});

test("не се публикуват годишни такси", () => {
    assert.doesNotMatch(JSON.stringify(raw.privateSchools), /€|евро|лева|лв\./i);
    const school = { ...raw.privateSchools.schools[0], fee: 1 };
    assert.throws(() => preparePrivateSchools({ ...raw.privateSchools, schools: [school] }), /такси/);
});

test("непълни данни се отхвърлят", () => {
    const school = { ...raw.privateSchools.schools[0], phone: "" };
    assert.throws(() => preparePrivateSchools({ ...raw.privateSchools, schools: [school] }), /phone/);
    assert.equal(preparePrivateSchools(undefined), null);
});

test("всяко училище има емблема с източник", () => {
    for (const s of list.schools) {
        for (const width of [600, 1200]) {
            assert.ok(existsSync(new URL(`../images/${s.image}-${width}.jpg`, import.meta.url)), `${s.id}: ${width}`);
        }
    }
    const school = { ...raw.privateSchools.schools[0], imageCredit: undefined };
    assert.throws(() => preparePrivateSchools({ ...raw.privateSchools, schools: [school] }), /източник/);
});

test("телефонни връзки", () => {
    assert.equal(phoneHref("052 656 740"), "tel:+35952656740");
    assert.equal(phoneHref("0896 612 095"), "tel:+359896612095");
});
