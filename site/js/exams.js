/* Матури от предишни години (НВО 7. клас) – проверка на данните. Без DOM. */

export const EXAM_SUBJECTS = { bel: "Български език и литература", math: "Математика" };

/** Проверява `exams` от schools.json и подрежда годините от най-новата към най-старата. */
export function prepareExams(exams) {
    if (!exams) return null;
    if (!/^https:\/\//.test(exams.archiveUrl ?? "")) throw new Error("exams: липсва archiveUrl");
    if (!exams.years?.length) throw new Error("exams: липсват години");
    const seen = new Set();
    const years = exams.years.map(y => {
        if (!Number.isInteger(y.year)) throw new Error("exams: невалидна година");
        if (seen.has(y.year)) throw new Error(`exams ${y.year}: повтаряща се година`);
        seen.add(y.year);
        for (const key of Object.keys(EXAM_SUBJECTS)) {
            const url = y[key];
            if (url != null && !/^https:\/\//.test(url)) throw new Error(`exams ${y.year}: невалиден адрес за ${key}`);
        }
        if (y.minutes != null && !(y.minutes > 0)) throw new Error(`exams ${y.year}: невалидна продължителност`);
        return { bel: null, math: null, minutes: null, note: "", ...y };
    });
    years.sort((a, b) => b.year - a.year);
    return { ...exams, years };
}
