(function () {
    "use strict";

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const nav = document.querySelector(".navbar");

    if (nav) {
        let lastY = window.scrollY;
        let ticking = false;

        const update = () => {
            const y = window.scrollY;
            const menuOpen = nav.querySelector(".navbar-collapse.show");
            nav.classList.toggle("is-scrolled", y > 8);
            if (y > lastY + 4 && y > 200 && !menuOpen) {
                nav.classList.add("is-hidden");
            } else if (y < lastY - 4 || y <= 200) {
                nav.classList.remove("is-hidden");
            }
            lastY = y;
            ticking = false;
        };

        window.addEventListener("scroll", () => {
            if (!ticking) {
                ticking = true;
                window.requestAnimationFrame(update);
            }
        }, { passive: true });

        nav.addEventListener("focusin", () => nav.classList.remove("is-hidden"));
        update();
    }

    const items = document.querySelectorAll("[data-reveal]");
    if (!reduceMotion && "IntersectionObserver" in window && items.length) {
        document.documentElement.classList.add("bk-reveal-on");
        const observer = new IntersectionObserver((entries) => {
            for (const entry of entries) {
                if (entry.isIntersecting) {
                    entry.target.classList.add("is-in");
                    observer.unobserve(entry.target);
                }
            }
        }, { rootMargin: "0px 0px -8% 0px" });
        items.forEach((item) => observer.observe(item));
    }
})();