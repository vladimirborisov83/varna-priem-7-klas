// Създава calendar/*.ics за локалната версия (папката не се пази в git). Публикуването го прави tools/build.mjs.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { calendarFiles } from "../js/ics.js";
import { prepareData } from "../js/schools.js";

export function writeCalendar(root, out) {
    const data = prepareData(JSON.parse(readFileSync(join(root, "data/schools.json"), "utf8")));
    const dir = join(out, "calendar");
    rmSync(dir, { recursive: true, force: true });
    if (!data.calendar) return;
    mkdirSync(dir, { recursive: true });
    for (const [name, text] of Object.entries(calendarFiles(data.calendar, data.meta.updated))) writeFileSync(join(dir, name), text);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const root = fileURLToPath(new URL("..", import.meta.url));
    writeCalendar(root, root);
}
