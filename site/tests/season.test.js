import { test } from "node:test";
import assert from "node:assert/strict";
import { isDecember } from "../js/season.js";

test("шапката върху логото е само през декември", () => {
    assert.equal(isDecember(new Date(2026, 11, 1)), true);
    assert.equal(isDecember(new Date(2026, 11, 31)), true);
    assert.equal(isDecember(new Date(2027, 0, 1)), false);
    assert.equal(isDecember(new Date(2026, 10, 30)), false);
});
