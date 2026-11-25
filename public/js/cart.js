(function () {
    "use strict";

    const PRODUCTS = {
        "boredom-kit": {
            name: "Boredom Kit",
            price: 16.99,
            image: "assets/kit.jpg",
        },
    };

    const CART_KEY = "bk-cart-v1";
    const MAX_QTY = 20;

    const money = new Intl.NumberFormat("lv-LV", { style: "currency", currency: "EUR" });

    function formatPrice(amount) {
        return amount > 0 ? money.format(amount) : "€ -";
    }

    function clampQty(value) {
        const n = Math.floor(Number(value));
        if (!Number.isFinite(n) || n < 1) return 0;
        return Math.min(n, MAX_QTY);
    }

    function load() {
        try {
            const data = JSON.parse(localStorage.getItem(CART_KEY) || "{}");
            const clean = {};
            for (const [id, qty] of Object.entries(data)) {
                const n = clampQty(qty);
                if (PRODUCTS[id] && n > 0) clean[id] = n;
            }
            return clean;
        } catch {
            return {};
        }
    }

    function save(cart) {
        try {
            localStorage.setItem(CART_KEY, JSON.stringify(cart));
        } catch {
        }
        render();
    }

    function add(id, qty) {
        if (!PRODUCTS[id]) return;
        const cart = load();
        cart[id] = Math.min((cart[id] || 0) + clampQty(qty), MAX_QTY);
        if (cart[id] < 1) delete cart[id];
        save(cart);
    }

    function setQty(id, qty) {
        const cart = load();
        const n = clampQty(qty);
        if (n > 0) cart[id] = n;
        else delete cart[id];
        save(cart);
    }

    function clear() {
        try {
            localStorage.removeItem(CART_KEY);
        } catch {}
        render();
    }

    function items() {
        return Object.entries(load()).map(([id, qty]) => ({
            id,
            qty,
            name: PRODUCTS[id].name,
            price: PRODUCTS[id].price,
            image: PRODUCTS[id].image,
            lineTotal: PRODUCTS[id].price * qty,
        }));
    }

    function total() {
        return items().reduce((sum, item) => sum + item.lineTotal, 0);
    }

    function count() {
        return items().reduce((sum, item) => sum + item.qty, 0);
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function renderList() {
        const list = document.getElementById("cartList");
        if (!list) return;

        const current = items();
        list.replaceChildren();

        for (const item of current) {
            const li = el("li", "cart-item d-flex align-items-center gap-3 mb-3");

            const img = el("img", "cart-item-img flex-shrink-0");
            img.src = item.image;
            img.alt = "";
            img.width = 64;
            img.height = 64;
            img.style.width = "64px";
            img.style.height = "64px";
            img.style.objectFit = "cover";
            li.append(img);

            const info = el("div", "flex-grow-1");
            info.append(el("div", "fw-bold", item.name));
            info.append(el("div", "small opacity-75 mb-2", formatPrice(item.price)));

            const qty = el("div", "d-flex align-items-center gap-2");
            const minus = el("button", "btn btn-sm qty-btn", "-");
            minus.type = "button";
            minus.setAttribute("aria-label", "Samazināt daudzumu");
            minus.addEventListener("click", () => setQty(item.id, item.qty - 1));

            const amount = el("span", "fw-bold", String(item.qty));
            amount.setAttribute("aria-live", "polite");

            const plus = el("button", "btn btn-sm qty-btn", "+");
            plus.type = "button";
            plus.setAttribute("aria-label", "Palielināt daudzumu");
            plus.disabled = item.qty >= MAX_QTY;
            plus.addEventListener("click", () => setQty(item.id, item.qty + 1));

            qty.append(minus, amount, plus);
            info.append(qty);
            li.append(info);

            const right = el("div", "text-end");
            right.append(el("div", "fw-bold mb-2", formatPrice(item.lineTotal)));
            const remove = el("button", "btn btn-sm btn-link p-0 text-decoration-none");
            remove.type = "button";
            remove.setAttribute("aria-label", "Izņemt no groza");
            remove.append(el("i", "bi-trash"));
            remove.addEventListener("click", () => setQty(item.id, 0));
            right.append(remove);
            li.append(right);

            list.append(li);
        }

        const empty = document.getElementById("cartEmpty");
        const footer = document.getElementById("cartFooter");
        if (empty) empty.hidden = current.length > 0;
        if (footer) footer.hidden = current.length === 0;

        const totalEl = document.getElementById("cartTotal");
        if (totalEl) totalEl.textContent = formatPrice(total());
    }

    function render() {
        const badge = document.getElementById("cartCount");
        if (badge) {
            const next = String(count());
            if (badge.dataset.ready && badge.textContent !== next) {
                badge.classList.remove("bump");
                void badge.offsetWidth;
                badge.classList.add("bump");
            }
            badge.textContent = next;
            badge.dataset.ready = "1";
        }

        document.querySelectorAll("[data-price-for]").forEach((node) => {
            const product = PRODUCTS[node.dataset.priceFor];
            if (product) node.textContent = formatPrice(product.price);
        });

        renderList();
        document.dispatchEvent(new CustomEvent("cart:changed"));
    }

    document.addEventListener("DOMContentLoaded", () => {
        document.querySelectorAll("[data-product-id]").forEach((button) => {
            button.addEventListener("click", () => {
                const input = button.dataset.qtyInput ? document.getElementById(button.dataset.qtyInput) : null;
                const qty = clampQty(input ? input.value : 1) || 1;
                add(button.dataset.productId, qty);
                if (input) input.value = 1;

                const panel = document.getElementById("cartPanel");
                if (panel && window.bootstrap) {
                    window.bootstrap.Offcanvas.getOrCreateInstance(panel).show();
                }
            });
        });

        render();
    });

    window.addEventListener("storage", (event) => {
        if (event.key === CART_KEY) render();
    });

    window.BKCart = { items, total, count, clear, formatPrice, MAX_QTY };
})();