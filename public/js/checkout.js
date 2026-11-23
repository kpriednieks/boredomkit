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

    function setupDelivery() {
        const parcelField = $("parcelField");
        const parcelInput = $("parcelLocker");
        document.querySelectorAll('input[name="delivery"]').forEach((radio) => {
            radio.addEventListener("change", () => {
                const parcel = $("deliveryParcel").checked;
                parcelField.hidden = !parcel;
                parcelInput.required = parcel;
                if (!parcel) parcelInput.value = "";
            });
        });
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
            delivery: f.namedItem("delivery").value,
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
            $("paymentIban").textContent = payment.iban || "";
            $("paymentDetails").hidden = !hasPayment;
            $("paymentPending").hidden = hasPayment;
            cart.clear();
            form.reset();
            show("successState");
        } catch {
            showError("Nav savienojuma ar serveri. Pārbaudi internetu un mēģini vēlreiz.");
        } finally {
            setBusy(false);
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        setupDelivery();
        renderSummary();
        $("orderForm").addEventListener("submit", submit);
    });

    document.addEventListener("cart:changed", () => {
        if (document.readyState !== "loading") renderSummary();
    });
})();