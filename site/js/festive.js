/* Празнична украса (DOM): падащ сняг и шапка върху логото през декември.
   Чистата логика е в season.js. Не пречи на кликове (pointer-events: none), скрита е за екранни четци
   и се изключва, когато потребителят е избрал „намалено движение“. */

import { isDecember, snowflakeCount, makeFlake } from "./season.js";

function startSnow() {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) return;

    const canvas = document.createElement("canvas");
    canvas.className = "snow";
    canvas.setAttribute("aria-hidden", "true");
    document.body.append(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) { canvas.remove(); return; }

    let width = 0, height = 0, flakes = [], last = 0, frame = 0;

    function resize() {
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        const count = snowflakeCount(width);
        while (flakes.length < count) flakes.push(makeFlake(width, height));
        flakes.length = count;
    }

    function tick(now) {
        const dt = Math.min((now - last) / 1000 || 0, 0.05);   // при връщане в раздела не „скачат“
        last = now;
        ctx.clearRect(0, 0, width, height);
        for (let i = 0; i < flakes.length; i++) {
            const f = flakes[i];
            f.y += f.speed * dt;
            f.phase += dt * 0.8;
            const x = f.x + Math.sin(f.phase) * f.sway;
            if (f.y > height + 8) { flakes[i] = makeFlake(width, height, Math.random, true); continue; }
            ctx.globalAlpha = f.opacity;
            ctx.beginPath();
            ctx.arc(x, f.y, f.size, 0, Math.PI * 2);
            ctx.fillStyle = "#fff";
            ctx.fill();
            // тънък син контур, за да се виждат и на светлия фон
            ctx.lineWidth = 0.8;
            ctx.strokeStyle = "rgb(120 150 190 / .55)";
            ctx.stroke();
        }
        frame = requestAnimationFrame(tick);
    }

    function stop() { cancelAnimationFrame(frame); frame = 0; ctx.clearRect(0, 0, width, height); }
    function start() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }

    resize();
    window.addEventListener("resize", resize);
    reduce.addEventListener("change", () => (reduce.matches ? stop() : start()));
    start();
}

function addSantaHat() {
    const brand = document.querySelector(".site-brand");
    if (!brand || brand.querySelector(".santa-hat")) return;
    const hat = document.createElement("span");
    hat.className = "santa-hat";
    hat.setAttribute("aria-hidden", "true");
    brand.append(hat);
}

export function startFestive() {
    startSnow();
    if (isDecember()) addSantaHat();
}
