/* Cloudflare Worker на БЕЛМА: пази ключа, ограничава въпросите и пита Claude.
   Не записва въпроси, отговори или IP адреси. */

import Anthropic from "@anthropic-ai/sdk";
import { DurableObject } from "cloudflare:workers";
import raw from "../../site/data/schools.json";
import html from "../../site/index.html";
import { answer, checkMessages, createBot, todayInSofia } from "./core.js";
import { VisitorLimits } from "./limiter.js";

const MAX_BODY = 60_000;   // байта
const bot = createBot(raw, html);

/** Един общ брояч: за посетител – в паметта, за деня – в хранилището (само дата и число). */
export class Limiter extends DurableObject {
    constructor(ctx, env) {
        super(ctx, env);
        this.visitors = new VisitorLimits({ minute: Number(env.PER_MINUTE), hour: Number(env.PER_HOUR) });
    }

    async take(visitor, day) {
        const saved = await this.ctx.storage.get("day");
        const used = saved?.day === day ? saved.count : 0;
        if (!(used < Number(this.env.PER_DAY))) return "day";
        const over = this.visitors.take(visitor, Date.now());
        if (over) return over;
        await this.ctx.storage.put("day", { day, count: used + 1 });
        return null;
    }
}

const STATUS = { bad_request: 400, too_long: 400, personal_data: 400, minute: 429, hour: 429, day: 429, refused: 200, unavailable: 503 };

export default {
    async fetch(request, env) {
        const origin = request.headers.get("Origin");
        if (!env.ALLOWED_ORIGINS.split(",").includes(origin)) return new Response("Forbidden", { status: 403 });
        const headers = { "Access-Control-Allow-Origin": origin, "Vary": "Origin", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
        if (request.method === "OPTIONS") {
            return new Response(null, {
                status: 204,
                headers: { ...headers, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" }
            });
        }
        const fail = code => Response.json({ error: code }, { status: STATUS[code], headers });
        if (request.method !== "POST" || new URL(request.url).pathname !== "/ask") return new Response("Not found", { status: 404, headers });
        if (!(Number(request.headers.get("Content-Length") || NaN) <= MAX_BODY)) return fail("bad_request");

        let messages;
        try { messages = checkMessages(await request.json()); }
        catch (e) { return fail(Object.hasOwn(STATUS, e.code ?? "") ? e.code : "bad_request"); }

        try {
            const today = todayInSofia();
            const limiter = env.LIMITER.get(env.LIMITER.idFromName("all"));
            const over = await limiter.take(request.headers.get("CF-Connecting-IP") ?? "?", today);
            if (over) return fail(over);
            const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 25_000 });
            const result = await answer({ bot, client, messages, today });
            if (result.text) return Response.json({ text: result.text }, { headers });
            return fail(result.stop === "refusal" ? "refused" : "unavailable");
        } catch (e) {
            console.error("грешка", e?.status ?? e?.name);   // без текста на въпроса
            return fail("unavailable");
        }
    }
};
