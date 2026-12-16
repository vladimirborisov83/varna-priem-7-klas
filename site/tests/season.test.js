import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isFestive } from "../js/season.js";

test("украсата е от 1 декември до 6 януари", () => {
    assert.equal(isFestive(new Date(2026, 10, 30)), false);
    assert.equal(isFestive(new Date(2026, 11, 1)), true);
    assert.equal(isFestive(new Date(2026, 11, 31)), true);
    assert.equal(isFestive(new Date(2027, 0, 6, 23, 59)), true);
    assert.equal(isFestive(new Date(2027, 0, 7)), false);
    assert.equal(isFestive(new Date(2027, 5, 18)), false);
});

test("гирляндът е скрит в HTML – показва го само festive.js", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    assert.match(html, /<div class="top-garland"[^>]*\shidden>/);
});
