/* Празнична украса: кога. Без DOM, за да се тества с `node --test`. */

/** Шапката върху логото се показва само през декември (месеците в Date са 0–11). */
export function isDecember(date = new Date()) {
    return date.getMonth() === 11;
}
