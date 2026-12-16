/* Празнична украса (DOM): шапка върху логото през декември. Кога се показва – в season.js.
   Не пречи на кликове (pointer-events: none) и е скрита за екранни четци. */

import { isDecember } from "./season.js";

function addSantaHat() {
    const brand = document.querySelector(".site-brand");
    if (!brand || brand.querySelector(".santa-hat")) return;
    const hat = document.createElement("span");
    hat.className = "santa-hat";
    hat.setAttribute("aria-hidden", "true");
    brand.append(hat);
}

export function startFestive() {
    if (isDecember()) addSantaHat();
}
