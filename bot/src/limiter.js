/* Ограничения срещу злоупотреба и неочаквани разходи. Чиста логика; worker.js я държи в Durable Object. */

const HOUR = 3_600_000;
const WINDOWS = [["minute", 60_000], ["hour", HOUR]];

/** Брояч за посетител – само в паметта, никога на диск. */
export class VisitorLimits {
    #seen = new Map();   // посетител → моменти на въпросите през последния час

    constructor({ minute, hour }) {
        this.max = { minute, hour };
    }

    /** Отчита въпрос; връща null или името на надхвърления период. */
    take(visitor, now) {
        if (this.#seen.size > 5000) {
            for (const [key, times] of this.#seen) if (now - times.at(-1) >= HOUR) this.#seen.delete(key);
        }
        const times = (this.#seen.get(visitor) ?? []).filter(t => now - t < HOUR);
        for (const [name, length] of WINDOWS) {
            if (times.filter(t => now - t < length).length >= this.max[name]) return name;
        }
        times.push(now);
        this.#seen.set(visitor, times);
        return null;
    }
}
