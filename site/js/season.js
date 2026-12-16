/* Празнична украса: кога и колко. Без DOM, за да се тества с `node --test`. */

/** Шапката върху логото се показва само през декември (месеците в Date са 0–11). */
export function isDecember(date = new Date()) {
    return date.getMonth() === 11;
}

/** Брой снежинки според ширината на екрана: малко, за да не пречат на четенето (18–40). */
export function snowflakeCount(width) {
    return Math.min(40, Math.max(18, Math.round(width / 45)));
}

/** Нова снежинка: размер, скорост на падане и люлеене. rnd е функция, която връща число от 0 до 1. */
export function makeFlake(width, height, rnd = Math.random, atTop = false) {
    const size = 1.5 + rnd() * 3;                       // 1,5–4,5 px: по-големите падат по-бързо (по-близо са)
    return {
        x: rnd() * width,
        y: atTop ? -size * 2 : rnd() * height,
        size,
        speed: 18 + size * 9 + rnd() * 14,               // px в секунда
        sway: 6 + rnd() * 14,                            // амплитуда на люлеене
        phase: rnd() * Math.PI * 2,
        opacity: 0.55 + rnd() * 0.4
    };
}
