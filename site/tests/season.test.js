import { test } from "node:test";
import assert from "node:assert/strict";
import { isDecember, snowflakeCount, makeFlake } from "../js/season.js";

test("шапката върху логото е само през декември", () => {
    assert.equal(isDecember(new Date(2026, 11, 1)), true);
    assert.equal(isDecember(new Date(2026, 11, 31)), true);
    assert.equal(isDecember(new Date(2027, 0, 1)), false);
    assert.equal(isDecember(new Date(2026, 10, 30)), false);
});

test("броят снежинки е малък и зависи от ширината", () => {
    assert.equal(snowflakeCount(320), 18);      // телефон
    assert.equal(snowflakeCount(1000), 22);
    assert.equal(snowflakeCount(3840), 40);     // най-много
});

test("снежинките са с различни размери и скорости, а нови започват над екрана", () => {
    let i = 0;
    const seq = [0.1, 0.9, 0.5, 0.3, 0.7, 0.2];
    const rnd = () => seq[i++ % seq.length];
    const a = makeFlake(1000, 800, rnd);
    const b = makeFlake(1000, 800, rnd, true);
    assert.ok(a.size >= 1.5 && a.size <= 4.5);
    assert.ok(a.opacity >= 0.55 && a.opacity <= 0.95);
    assert.ok(b.y < 0, "нова снежинка започва над екрана");
    assert.notEqual(a.size, b.size);
    const small = makeFlake(1000, 800, () => 0), big = makeFlake(1000, 800, () => 0.999);
    assert.ok(big.speed > small.speed, "по-големите падат по-бързо");
});
