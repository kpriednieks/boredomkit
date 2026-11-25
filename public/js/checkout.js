(function () {
    "use strict";

    const cart = window.BKCart;

    function $(id) {
        return document.getElementById(id);
    }

    function show(sectionId) {
        for (const id of ["emptyState", "successState", "orderState"]) {
            $(id).hidden = id !== sectionId;
        }
        window.scrollTo({ top: 0 });
    }

    function renderSummary() {
        const list = $("summaryList");
        const items = cart.items();
        list.replaceChildren();

        for (const item of items) {
            const li = document.createElement("li");
            li.className = "d-flex justify-content-between mb-2";
            const left = document.createElement("span");
            left.textContent = `${item.name} × ${item.qty}`;
            const right = document.createElement("span");
            right.textContent = cart.formatPrice(item.lineTotal);
            li.append(left, right);
            list.append(li);
        }

        $("summaryTotal").textContent = cart.formatPrice(cart.total());

        if (!$("successState").hidden) return;
        show(items.length ? "orderState" : "emptyState");
    }

    const QR_LIB = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js";

    function loadQrLib() {
        if (window.qrcode) return Promise.resolve(window.qrcode);
        return new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = QR_LIB;
            script.onload = () => (window.qrcode ? resolve(window.qrcode) : reject(new Error("qrcode missing")));
            script.onerror = reject;
            document.head.append(script);
        });
    }

    function epcPayload(payment, amount, reference) {
        return [
            "BCD",
            "002",
            "1",
            "SCT",
            payment.bic || "",
            payment.recipient.slice(0, 70),
            payment.iban.replace(/\s+/g, ""),
            `EUR${amount.toFixed(2)}`,
            "",
            "",
            reference.slice(0, 140),
        ].join("\n");
    }

    async function showPaymentQr(payment, amount, reference) {
        const box = $("paymentQrBox");
        if (!box || !(amount > 0)) return;
        try {
            const qrcode = await loadQrLib();
            qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
            const qr = qrcode(0, "M");
            qr.addData(epcPayload(payment, amount, reference), "Byte");
            qr.make();
            $("paymentQr").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true, alt: "Maksājuma QR kods" });
            box.hidden = false;
        } catch {
            box.hidden = true;
        }
    }

    function formatIban(iban) {
        return iban.replace(/\s+/g, "").replace(/(.{4})/g, "$1 ").trim();
    }

    async function copyText(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            const area = document.createElement("textarea");
            area.value = text;
            area.setAttribute("readonly", "");
            area.style.position = "fixed";
            area.style.opacity = "0";
            document.body.append(area);
            area.select();
            let ok = false;
            try {
                ok = document.execCommand("copy");
            } catch {}
            area.remove();
            return ok;
        }
    }

    function setupCopyButtons() {
        document.querySelectorAll("[data-copy]").forEach((button) => {
            const label = button.querySelector("span");
            const icon = button.querySelector("i");
            let timer;
            button.addEventListener("click", async () => {
                const source = $(button.dataset.copy);
                const text = source.dataset.value || source.textContent.trim();
                if (!text) return;
                const ok = await copyText(text);
                label.textContent = ok ? "Nokopēts" : "Neizdevās";
                icon.className = ok ? "bi-check2" : "bi-x";
                button.classList.toggle("is-done", ok);
                clearTimeout(timer);
                timer = setTimeout(() => {
                    label.textContent = "Kopēt";
                    icon.className = "bi-copy";
                    button.classList.remove("is-done");
                }, 1800);
            });
        });
    }

    let lockers = null;

    function matchLocker() {
        const input = $("parcelLocker");
        const value = input.value.trim().toLowerCase();
        const locker = lockers ? lockers.find((l) => l.label.toLowerCase() === value) : null;
        $("lockerId").value = locker ? locker.id : "";
        input.setCustomValidity(lockers && !locker ? "Izvēlies pakomātu no saraksta." : "");
    }

    async function setupLockers() {
        const input = $("parcelLocker");
        input.addEventListener("input", matchLocker);
        input.addEventListener("change", matchLocker);
        try {
            const response = await fetch("/api/lockers");
            if (!response.ok) throw new Error(String(response.status));
            const list = await response.json();
            if (!Array.isArray(list) || !list.length) throw new Error("empty");
            lockers = list;
            const options = list.map((l) => {
                const option = document.createElement("option");
                option.value = l.label;
                return option;
            });
            $("lockerList").replaceChildren(...options);
        } catch {
            lockers = null;
            input.placeholder = "Pakomāta nosaukums vai adrese";
            $("lockerError").textContent = "Lūdzu, norādi Omniva pakomātu.";
        }
        matchLocker();
    }

    function setBusy(busy) {
        $("submitButton").disabled = busy;
        $("submitSpinner").hidden = !busy;
    }

    function showError(message) {
        const box = $("formError");
        box.textContent = message;
        box.hidden = false;
    }

    async function submit(event) {
        event.preventDefault();
        const form = event.target;
        $("formError").hidden = true;

        matchLocker();
        form.classList.add("was-validated");
        if (!form.checkValidity()) {
            const firstInvalid = form.querySelector(":invalid");
            if (firstInvalid) firstInvalid.focus();
            return;
        }

        const items = cart.items();
        if (!items.length) {
            show("emptyState");
            return;
        }

        const f = form.elements;
        const payload = {
            items: items.map((item) => ({ id: item.id, qty: item.qty })),
            name: f.namedItem("name").value.trim(),
            email: f.namedItem("email").value.trim(),
            phone: f.namedItem("phone").value.trim(),
            lockerId: f.namedItem("lockerId").value,
            parcelLocker: f.namedItem("parcelLocker").value.trim(),
            comment: f.namedItem("comment").value.trim(),
            newsletter: f.namedItem("newsletter").checked,
            website: f.namedItem("website").value,
        };

        setBusy(true);
        try {
            const response = await fetch("/api/orders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                showError(data.error || "Neizdevās nosūtīt pasūtījumu. Mēģini vēlreiz vai raksti uz boredomkit26@gmail.com.");
                return;
            }

            $("orderNumber").textContent = data.orderNumber || "";
            $("orderTotal").textContent = cart.formatPrice(Number(data.total) || cart.total());
            const payment = data.payment || {};
            const hasPayment = Boolean(payment.recipient && payment.iban);
            $("paymentRecipient").textContent = payment.recipient || "";
            $("paymentIban").textContent = payment.iban ? formatIban(payment.iban) : "";
            $("paymentIban").dataset.value = (payment.iban || "").replace(/\s+/g, "");
            $("paymentReference").textContent = data.orderNumber || "";
            document.querySelectorAll("[data-payment-row]").forEach((row) => (row.hidden = !hasPayment));
            $("paymentIntro").hidden = !hasPayment;
            $("paymentPending").hidden = hasPayment;
            $("paymentQrBox").hidden = true;
            if (hasPayment) showPaymentQr(payment, Number(data.total) || cart.total(), data.orderNumber || "");
            cart.clear();
            form.reset();
            form.classList.remove("was-validated");
            show("successState");
        } catch {
            showError("Nav savienojuma ar serveri. Pārbaudi internetu un mēģini vēlreiz.");
        } finally {
            setBusy(false);
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        setupLockers();
        setupCopyButtons();
        renderSummary();
        $("orderForm").addEventListener("submit", submit);
    });

    document.addEventListener("cart:changed", () => {
        if (document.readyState !== "loading") renderSummary();
    });
})();