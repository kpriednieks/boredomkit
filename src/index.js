const PRODUCTS = {
    "boredom-kit": { name: "Boredom Kit", priceCents: 0 },
};

const MAX_QTY = 20;
const MAX_BODY = 10000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[0-9+ ()\-]{8,20}$/;

function json(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
        },
    });
}

function fail(message, status = 400) {
    return json({ error: message }, status);
}

function text(value, max) {
    if (typeof value !== "string") return "";
    return value.trim().slice(0, max);
}

export function orderNumber(id) {
    return `BK-${1000 + id}`;
}

function validate(body) {
    if (!body || typeof body !== "object") return { error: "Nederīgs pieprasījums." };

    if (text(body.website, 200)) return { error: "Neizdevās nosūtīt pasūtījumu." };

    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 10) {
        return { error: "Grozs ir tukšs." };
    }

    const merged = new Map();
    for (const item of body.items) {
        const product = item && PRODUCTS[item.id];
        const qty = Math.floor(Number(item && item.qty));
        if (!product || !Number.isFinite(qty) || qty < 1) return { error: "Grozā ir nederīga prece." };
        merged.set(item.id, Math.min((merged.get(item.id) || 0) + qty, MAX_QTY));
    }

    const items = [];
    let totalCents = 0;
    for (const [id, qty] of merged) {
        const { name, priceCents } = PRODUCTS[id];
        items.push({ id, name, qty, priceCents });
        totalCents += priceCents * qty;
    }

    const name = text(body.name, 100);
    const email = text(body.email, 200);
    const phone = text(body.phone, 20);
    const delivery = body.delivery === "parcel" ? "parcel" : body.delivery === "pickup" ? "pickup" : "";
    const parcelLocker = text(body.parcelLocker, 200);
    const comment = text(body.comment, 500);

    if (name.length < 2) return { error: "Lūdzu, ieraksti savu vārdu un uzvārdu." };
    if (!EMAIL_RE.test(email)) return { error: "Lūdzu, ieraksti derīgu e-pasta adresi." };
    if (!PHONE_RE.test(phone)) return { error: "Lūdzu, ieraksti derīgu tālruņa numuru." };
    if (!delivery) return { error: "Lūdzu, izvēlies saņemšanas veidu." };
    if (delivery === "parcel" && parcelLocker.length < 3) return { error: "Lūdzu, norādi pakomātu." };

    return {
        order: {
            name,
            email,
            phone,
            delivery,
            parcelLocker: delivery === "parcel" ? parcelLocker : null,
            comment: comment || null,
            items,
            totalCents,
        },
    };
}

async function createOrder(request, env) {
    const origin = request.headers.get("Origin");
    if (origin && origin !== new URL(request.url).origin) return fail("Nav atļauts.", 403);

    if (!(request.headers.get("Content-Type") || "").includes("application/json")) {
        return fail("Nederīgs pieprasījums.", 415);
    }

    const raw = await request.text();
    if (raw.length > MAX_BODY) return fail("Pieprasījums ir pārāk liels.", 413);

    let body;
    try {
        body = JSON.parse(raw);
    } catch {
        return fail("Nederīgs pieprasījums.");
    }

    const { error, order } = validate(body);
    if (error) return fail(error);

    try {
        const row = await env.DB.prepare(
            `INSERT INTO orders (name, email, phone, delivery, parcel_locker, comment, items, total_cents)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             RETURNING id`
        )
            .bind(
                order.name,
                order.email,
                order.phone,
                order.delivery,
                order.parcelLocker,
                order.comment,
                JSON.stringify(order.items),
                order.totalCents
            )
            .first();

        return json({ orderNumber: orderNumber(row.id), total: order.totalCents / 100 }, 201);
    } catch (err) {
        console.error("Saving order failed:", err);
        return fail("Neizdevās saglabāt pasūtījumu. Mēģini vēlreiz vai raksti uz boredomkitsmu@gmail.com.", 500);
    }
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        if (url.pathname === "/api/orders") {
            if (request.method !== "POST") return fail("Metode nav atļauta.", 405);
            return createOrder(request, env);
        }

        if (url.pathname.startsWith("/api/")) return fail("Nav atrasts.", 404);

        return env.ASSETS.fetch(request);
    },
};