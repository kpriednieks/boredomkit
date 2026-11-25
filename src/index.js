const PRODUCTS = {
    "boredom-kit": { name: "Boredom Kit", priceCents: 1699 },
};

const SHOP = {
    name: "Boredom Kit",
    from: "Boredom Kit <pasutijumi@boredomkit.lv>",
    teamEmails: ["boredomkitsmu@gmail.com"],
    contactEmail: "boredomkit26@gmail.com",
    paymentRecipient: "NIKOLE NOVIKOVA",
    paymentIban: "LV41HABA0551045579579",
    paymentBic: "HABALV22",
};

const MAX_QTY = 20;
const MAX_BODY = 10000;
const KEEP_ORDERS = "-2 years";
const OMNIVA_URL = "https://www.omniva.ee/locations.json";
const LOCKERS_TTL = 6 * 60 * 60 * 1000;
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

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function euro(cents) {
    return cents > 0 ? `${(cents / 100).toFixed(2).replace(".", ",")} €` : "-";
}

export function orderNumber(id) {
    return `BK-${1000 + id}`;
}

function paymentInfo() {
    if (!SHOP.paymentRecipient || !SHOP.paymentIban) return null;
    return { recipient: SHOP.paymentRecipient, iban: SHOP.paymentIban, bic: SHOP.paymentBic };
}

function deliveryText(order) {
    return `Omniva pakomāts: ${order.parcelLocker}`;
}

let lockersCache = { at: 0, list: null };

function lockerLabel(name, city) {
    return city && !name.includes(city) ? `${name}, ${city}` : name;
}

async function omnivaLockers() {
    if (lockersCache.list && Date.now() - lockersCache.at < LOCKERS_TTL) return lockersCache.list;
    try {
        const response = await fetch(OMNIVA_URL, { cf: { cacheTtl: 21600, cacheEverything: true } });
        if (!response.ok) throw new Error(`Omniva ${response.status}`);
        const data = await response.json();
        const list = data
            .filter((l) => l && l.A0_NAME === "LV" && Number(l.TYPE) === 0 && l.ZIP && l.NAME)
            .map((l) => {
                const city = String(l.A2_NAME || l.A1_NAME || "").trim();
                const name = String(l.NAME).trim();
                return { id: String(l.ZIP), label: lockerLabel(name, city), city };
            })
            .sort((a, b) => a.city.localeCompare(b.city, "lv") || a.label.localeCompare(b.label, "lv"));
        if (!list.length) throw new Error("Omniva list is empty");
        lockersCache = { at: Date.now(), list };
        return list;
    } catch (err) {
        console.error("Loading Omniva lockers failed:", err);
        return lockersCache.list;
    }
}

function validate(body, lockers) {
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
    const lockerId = text(body.lockerId, 20);
    const typedLocker = text(body.parcelLocker, 200);
    const comment = text(body.comment, 500);
    const newsletter = body.newsletter === true;

    if (name.length < 2) return { error: "Lūdzu, ieraksti savu vārdu un uzvārdu." };
    if (!EMAIL_RE.test(email)) return { error: "Lūdzu, ieraksti derīgu e-pasta adresi." };
    if (!PHONE_RE.test(phone)) return { error: "Lūdzu, ieraksti derīgu tālruņa numuru." };

    let parcelLocker;
    if (lockers) {
        const locker = lockers.find((l) => l.id === lockerId);
        if (!locker) return { error: "Lūdzu, izvēlies Omniva pakomātu no saraksta." };
        parcelLocker = `${locker.label} (${locker.id})`;
    } else {
        if (typedLocker.length < 3) return { error: "Lūdzu, norādi Omniva pakomātu." };
        parcelLocker = typedLocker;
    }

    return {
        order: {
            name,
            email,
            phone,
            delivery: "omniva",
            parcelLocker,
            comment: comment || null,
            newsletter,
            items,
            totalCents,
        },
    };
}

function itemsTable(order) {
    const rows = order.items
        .map(
            (item) => `
            <tr>
                <td style="padding:6px 0">${escapeHtml(item.name)} × ${item.qty}</td>
                <td style="padding:6px 0;text-align:right">${euro(item.priceCents * item.qty)}</td>
            </tr>`
        )
        .join("");
    return `
        <table style="width:100%;border-collapse:collapse;margin:12px 0">
            ${rows}
            <tr>
                <td style="padding:10px 0;border-top:1px solid #ddd;font-weight:bold">Kopā</td>
                <td style="padding:10px 0;border-top:1px solid #ddd;text-align:right;font-weight:bold">${euro(order.totalCents)}</td>
            </tr>
        </table>`;
}

function layout(title, body) {
    return `<!DOCTYPE html>
<html lang="lv">
<body style="margin:0;background:#fffdf7;font-family:Arial,Helvetica,sans-serif;color:#24113a">
    <div style="max-width:560px;margin:0 auto;padding:24px">
        <h1 style="font-size:22px;margin:0 0 16px">${title}</h1>
        ${body}
        <p style="margin-top:32px;font-size:13px;color:#7a6a88">
            Boredom Kit · Skolēnu mācību uzņēmums · Profesionālā vidusskola “Victoria”<br>
            <a href="mailto:${SHOP.contactEmail}" style="color:#7b2fd6">${SHOP.contactEmail}</a>
        </p>
    </div>
</body>
</html>`;
}

export function buildCustomerEmail(order, number) {
    const payment = paymentInfo();
    const paymentHtml = payment
        ? `<p style="margin:4px 0">Saņēmējs: <strong>${escapeHtml(payment.recipient)}</strong></p>
           <p style="margin:4px 0">Konts: <strong>${escapeHtml(payment.iban)}</strong></p>
           <p style="margin:4px 0">Summa: <strong>${euro(order.totalCents)}</strong></p>
           <p style="margin:4px 0">Maksājuma mērķis: <strong>${number}</strong></p>`
        : `<p style="margin:4px 0">Apmaksas informāciju tev drīzumā nosūtīsim atsevišķi.</p>`;
    const paymentText = payment
        ? `Saņēmējs: ${payment.recipient}\nKonts: ${payment.iban}\nSumma: ${euro(order.totalCents)}\nMaksājuma mērķis: ${number}`
        : "Apmaksas informāciju tev drīzumā nosūtīsim atsevišķi.";

    const html = layout(
        "Paldies par pasūtījumu! 🎉",
        `<p>Sveiki, ${escapeHtml(order.name)}!</p>
         <p>Esam saņēmuši tavu pasūtījumu <strong>${number}</strong>.</p>
         ${itemsTable(order)}
         <p><strong>${escapeHtml(deliveryText(order))}</strong></p>
         <h2 style="font-size:17px;margin:24px 0 8px">Kā samaksāt</h2>
         ${paymentHtml}
         <p style="margin-top:24px">Ja ir jautājumi, vienkārši atbildi uz šo e-pastu.</p>`
    );

    const lines = order.items.map((item) => `${item.name} × ${item.qty}: ${euro(item.priceCents * item.qty)}`);
    const plain = [
        `Sveiki, ${order.name}!`,
        "",
        `Esam saņēmuši tavu pasūtījumu ${number}.`,
        "",
        ...lines,
        `Kopā: ${euro(order.totalCents)}`,
        deliveryText(order),
        "",
        "Kā samaksāt:",
        paymentText,
        "",
        "Ja ir jautājumi, vienkārši atbildi uz šo e-pastu.",
        "Boredom Kit",
    ].join("\n");

    return {
        to: order.email,
        replyTo: SHOP.contactEmail,
        subject: `Paldies par pasūtījumu ${number}!`,
        html,
        text: plain,
    };
}

export function buildTeamEmail(order, number) {
    const html = layout(
        `Jauns pasūtījums ${number}`,
        `${itemsTable(order)}
         <p style="margin:4px 0">Vārds: <strong>${escapeHtml(order.name)}</strong></p>
         <p style="margin:4px 0">E-pasts: <strong>${escapeHtml(order.email)}</strong></p>
         <p style="margin:4px 0">Tālrunis: <strong>${escapeHtml(order.phone)}</strong></p>
         <p style="margin:4px 0">${escapeHtml(deliveryText(order))}</p>
         <p style="margin:4px 0">Jaunumi e-pastā: <strong>${order.newsletter ? "Jā" : "Nē"}</strong></p>
         ${order.comment ? `<p style="margin:12px 0 4px">Komentārs:</p><p style="margin:4px 0;white-space:pre-wrap">${escapeHtml(order.comment)}</p>` : ""}
         <p style="margin-top:20px">Atbildot uz šo e-pastu, atbilde aizies tieši pircējam.</p>`
    );

    const plain = [
        `Jauns pasūtījums ${number}`,
        "",
        ...order.items.map((item) => `${item.name} × ${item.qty}: ${euro(item.priceCents * item.qty)}`),
        `Kopā: ${euro(order.totalCents)}`,
        "",
        `Vārds: ${order.name}`,
        `E-pasts: ${order.email}`,
        `Tālrunis: ${order.phone}`,
        deliveryText(order),
        `Jaunumi e-pastā: ${order.newsletter ? "Jā" : "Nē"}`,
        order.comment ? `Komentārs: ${order.comment}` : "",
    ].join("\n");

    return {
        to: SHOP.teamEmails,
        replyTo: order.email,
        subject: `Jauns pasūtījums ${number} - ${order.name}`,
        html,
        text: plain,
    };
}

async function sendEmail(env, message) {
    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            from: SHOP.from,
            to: [].concat(message.to),
            reply_to: message.replyTo,
            subject: message.subject,
            html: message.html,
            text: message.text,
        }),
    });
    if (!response.ok) {
        console.error(`Email to ${message.to} failed:`, response.status, await response.text());
    }
}

async function sendOrderEmails(env, order, number) {
    if (!env.RESEND_API_KEY) {
        console.warn("RESEND_API_KEY is not set, so no emails were sent for", number);
        return;
    }
    const results = await Promise.allSettled([
        sendEmail(env, buildTeamEmail(order, number)),
        sendEmail(env, buildCustomerEmail(order, number)),
    ]);
    for (const result of results) {
        if (result.status === "rejected") console.error("Email error:", result.reason);
    }
}

async function createOrder(request, env, ctx) {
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

    const { error, order } = validate(body, await omnivaLockers());
    if (error) return fail(error);

    let row;
    try {
        row = await env.DB.prepare(
            `INSERT INTO orders (name, email, phone, delivery, parcel_locker, comment, newsletter, items, total_cents)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             RETURNING id`
        )
            .bind(
                order.name,
                order.email,
                order.phone,
                order.delivery,
                order.parcelLocker,
                order.comment,
                order.newsletter ? 1 : 0,
                JSON.stringify(order.items),
                order.totalCents
            )
            .first();
    } catch (err) {
        console.error("Saving order failed:", err);
        return fail(`Neizdevās saglabāt pasūtījumu. Mēģini vēlreiz vai raksti uz ${SHOP.contactEmail}.`, 500);
    }

    const number = orderNumber(row.id);
    ctx.waitUntil(sendOrderEmails(env, order, number));

    return json({ orderNumber: number, total: order.totalCents / 100, payment: paymentInfo() }, 201);
}

export default {
    async fetch(request, env, ctx) {
        const url = new URL(request.url);

        if (url.pathname === "/api/orders") {
            if (request.method !== "POST") return fail("Metode nav atļauta.", 405);
            return createOrder(request, env, ctx);
        }

        if (url.pathname === "/api/lockers") {
            if (request.method !== "GET") return fail("Metode nav atļauta.", 405);
            const lockers = await omnivaLockers();
            if (!lockers) return fail("Neizdevās ielādēt pakomātu sarakstu.", 502);
            return new Response(JSON.stringify(lockers.map(({ id, label }) => ({ id, label }))), {
                headers: {
                    "Content-Type": "application/json; charset=utf-8",
                    "Cache-Control": "public, max-age=3600",
                },
            });
        }

        if (url.pathname.startsWith("/api/")) return fail("Nav atrasts.", 404);

        return env.ASSETS.fetch(request);
    },

    async scheduled(controller, env, ctx) {
        ctx.waitUntil(
            env.DB.prepare("DELETE FROM orders WHERE created_at < datetime('now', ?)").bind(KEEP_ORDERS).run()
        );
    },
};