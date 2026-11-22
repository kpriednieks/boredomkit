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

    const video = document.getElementById("kitVideo");
    if (video) {
        if (reduceMotion || !("IntersectionObserver" in window)) {
            video.controls = true;
            video.preload = "metadata";
        } else {
            const videoWatcher = new IntersectionObserver((entries) => {
                for (const entry of entries) {
                    if (entry.isIntersecting) {
                        const playing = video.play();
                        if (playing && playing.catch) playing.catch(() => {
                            video.controls = true;
                        });
                    } else {
                        video.pause();
                    }
                }
            }, { threshold: 0.25 });
            videoWatcher.observe(video);
        }
    }

    const dogSpot = document.getElementById("dogSpot");
    if (dogSpot) {
        const LINKS = 5;
        const LINK = 30;
        const SEG = { w: 40, h: 82, ox: 20, oy: 35 };
        const HEAD = { w: 86, h: 80, ox: 10, oy: 42 };
        const FOOT = 38;
        const BASE = "#ff8326";
        const TONE = "#ec6f1c";
        const EDGE = "#c9580f";
        const svgNs = "http://www.w3.org/2000/svg";
        const band = dogSpot.closest("section") || dogSpot;
        const hint = document.getElementById("dogHint");
        const callButton = document.getElementById("dogCall");
        const small = window.matchMedia("(max-width: 575.98px)");

        const layer = document.createElement("div");
        layer.className = "bk-dog-layer";
        layer.setAttribute("aria-hidden", "true");
        const dog = document.createElement("div");
        dog.className = "bk-dog";
        layer.append(dog);
        document.body.append(layer);

        const makePart = (viewBox, markup) => {
            const el = document.createElement("div");
            el.className = "bk-dog-part";
            const svg = document.createElementNS(svgNs, "svg");
            svg.setAttribute("viewBox", viewBox);
            svg.innerHTML = markup;
            el.append(svg);
            return el;
        };

        const LINE = `stroke="${EDGE}" stroke-width="1.1" stroke-linejoin="round"`;
        const leg = (h, x) => {
            const y1 = 35 + h / 2 - 9;
            const y2 = 35 + FOOT - 7;
            const d = `M${x} ${y1} L${x + 15} ${y2}`;
            return `<path d="${d}" stroke="${EDGE}" stroke-width="16.2" stroke-linecap="round"/><ellipse cx="${x + 18}" cy="${y2 + 1.5}" rx="9.6" ry="6.6" fill="${EDGE}"/><path d="${d}" stroke="${BASE}" stroke-width="14" stroke-linecap="round"/><ellipse cx="${x + 18}" cy="${y2 + 1.5}" rx="8.5" ry="5.5" fill="${BASE}"/>`;
        };
        const bodySvg = (h, legX) => `${legX === null ? "" : leg(h, legX)}<rect x="4.5" y="${35 - h / 2}" width="31" height="${h}" rx="${h * 0.3}" fill="${BASE}" ${LINE}/>`;
        const coneSvg = `<path d="M6 25 Q4 35 6 45 L34 53 Q37.5 35 34 17 Z" fill="${BASE}" ${LINE}/>`;
        const nubSvg = `<path d="M36 26 L17 27 A8 8 0 0 0 17 43 L36 44 Q38 35 36 26 Z" fill="${BASE}" ${LINE}/>`;
        const headSvg = `<path d="M20 28 Q19 9 26 6 Q35 10 39 25 Z" fill="${TONE}" ${LINE}/><ellipse cx="55" cy="47" rx="15" ry="10.5" fill="${TONE}" ${LINE}/><circle cx="33" cy="42" r="25" fill="${BASE}" ${LINE}/><circle cx="44" cy="36" r="4" fill="${TONE}"/>`;

        const segments = [
            makePart(`0 0 ${SEG.w} ${SEG.h}`, bodySvg(46, 14)),
            makePart(`0 0 ${SEG.w} ${SEG.h}`, bodySvg(44, null)),
            makePart(`0 0 ${SEG.w} ${SEG.h}`, bodySvg(42, 6)),
            makePart(`0 0 ${SEG.w} ${SEG.h}`, coneSvg),
            makePart(`0 0 ${SEG.w} ${SEG.h}`, nubSvg),
        ];
        const head = makePart(`0 0 ${HEAD.w} ${HEAD.h}`, headSvg);
        for (let i = segments.length - 1; i >= 0; i--) dog.append(segments[i]);
        dog.append(head);

        let scale = 1;
        let linkLength = LINK;
        let points = [];
        let home = [];
        let homeFloor = 0;
        let floor = null;
        let grabbed = -1;
        let lifted = false;
        let grabStartY = 0;
        let anchorX = 0;
        let lastPointerX = 0;
        let grabOffset = { x: 0, y: 0 };
        let pointer = { x: 0, y: 0, cx: 0, cy: 0 };
        let homing = false;
        let running = false;
        let restFrames = 0;
        let groundFrames = 0;
        let sinceDrop = 0;
        let placed = false;
        let facing = 1;
        let flip = 1;
        let turn = null;

        const size = (el, box) => {
            el.style.width = box.w * scale + "px";
            el.style.height = box.h * scale + "px";
            el.style.transformOrigin = `${box.ox * scale}px ${box.oy * scale}px`;
        };

        const setSizes = () => {
            scale = small.matches ? 1 : 1.3;
            linkLength = LINK * scale;
            size(head, HEAD);
            segments.forEach((seg) => size(seg, SEG));
        };

        const sizeLayer = () => {
            layer.style.height = "0px";
            layer.style.height = document.documentElement.scrollHeight + "px";
        };

        const marginOf = (i) => (i === 0 ? 70 : i === LINKS ? 20 : 36) * scale;

        const isUpright = () => {
            const dx = points[0].x - points[LINKS].x;
            if (Math.abs(dx) < linkLength * 0.5) return true;
            return Math.sign(dx) === facing;
        };

        const groundY = () => {
            if (floor === null) return Infinity;
            return floor - (isUpright() ? FOOT + 1 : 24) * scale;
        };

        const floors = () => {
            const list = [];
            document.querySelectorAll("main > section, footer").forEach((el) => {
                const r = el.getBoundingClientRect();
                if (r.height > 0) list.push(r.bottom + window.scrollY);
            });
            list.push(layer.clientHeight);
            return list.sort((a, b) => a - b);
        };

        const findFloor = () => {
            const lowest = points.reduce((m, pt) => Math.max(m, pt.y), -Infinity) + FOOT * scale * 0.5;
            return floors().find((f) => f >= lowest) ?? layer.clientHeight;
        };

        const computeHome = () => {
            const r = dogSpot.getBoundingClientRect();
            const b = band.getBoundingClientRect();
            homeFloor = b.bottom + window.scrollY;
            const span = (16 + LINKS * LINK + HEAD.w - HEAD.ox) * scale;
            const left = r.left + window.scrollX + (window.innerWidth < 992 ? 0 : (r.width - span) / 2);
            const headX = left + (16 + LINKS * LINK) * scale;
            const y = homeFloor - (FOOT + 1) * scale;
            home = [];
            for (let i = 0; i <= LINKS; i++) home.push({ x: headX - i * linkLength, y });
        };

        const placeHome = () => {
            points = home.map((h) => ({ x: h.x, y: h.y, px: h.x, py: h.y }));
            floor = homeFloor;
            facing = 1;
            flip = 1;
            turn = null;
            dog.style.transform = "";
            placed = true;
        };

        const startTurn = () => {
            if (turn) return;
            const ax = grabbed >= 0 ? points[grabbed].x : points.reduce((m, pt) => m + pt.x, 0) / points.length;
            turn = { s: 1, phase: 1, ax };
        };

        const stepTurn = () => {
            if (!turn) return;
            if (grabbed >= 0) turn.ax = points[grabbed].x;
            if (turn.phase === 1) {
                turn.s -= 0.14;
                if (turn.s <= 0) {
                    turn.s = 0;
                    points.forEach((pt) => {
                        pt.x = 2 * turn.ax - pt.x;
                        pt.px = 2 * turn.ax - pt.px;
                    });
                    grabOffset.x = -grabOffset.x;
                    const wallWidth = layer.clientWidth;
                    let shift = 0;
                    points.forEach((pt, i) => {
                        const m = marginOf(i);
                        if (pt.x + shift > wallWidth - m) shift = wallWidth - m - pt.x;
                    });
                    points.forEach((pt, i) => {
                        const m = marginOf(i);
                        if (pt.x + shift < m) shift = m - pt.x;
                    });
                    if (shift) {
                        points.forEach((pt) => {
                            pt.x += shift;
                            pt.px += shift;
                        });
                        turn.ax += shift;
                    }
                    facing = -facing;
                    flip = facing;
                    turn.phase = 2;
                }
            } else {
                turn.s += 0.14;
                if (turn.s >= 1) turn = null;
            }
            dog.style.transform = turn ? `translate(${turn.ax}px, 0) scale(${Math.max(turn.s, 0.001)}, 1) translate(${-turn.ax}px, 0)` : "";
        };

        const render = () => {
            const place = (el, x, y, ox, oy, angle) => {
                el.style.transform = `translate(${x - ox}px, ${y - oy}px) rotate(${angle}rad) scale(1, ${flip})`;
            };
            for (let i = 0; i < LINKS; i++) {
                const a = points[i];
                const b = points[i + 1];
                place(segments[i], (a.x + b.x) / 2, (a.y + b.y) / 2, SEG.ox * scale, SEG.oy * scale, Math.atan2(a.y - b.y, a.x - b.x));
            }
            const h0 = points[0];
            const h1 = points[1];
            place(head, h0.x, h0.y, HEAD.ox * scale, HEAD.oy * scale, Math.atan2(h0.y - h1.y, h0.x - h1.x));
        };

        const updateCall = () => {
            if (!points.length || !home.length) return;
            const away = Math.hypot(points[0].x - home[0].x, points[0].y - home[0].y) > 90 * scale;
            if (hint) hint.hidden = away;
            if (callButton) callButton.hidden = !away;
        };

        const simulate = () => {
            const width = layer.clientWidth;
            const margin = 24 * scale;
            const gravity = 0.55 * scale;

            if (grabbed >= 0) {
                if (lifted) {
                    if (pointer.cy < 70) window.scrollBy(0, -10);
                    else if (pointer.cy > window.innerHeight - 70) window.scrollBy(0, 10);
                }
                pointer.x = pointer.cx + window.scrollX;
                pointer.y = pointer.cy + window.scrollY;
                if (!lifted && pointer.y < grabStartY - 22 * scale) {
                    lifted = true;
                    floor = null;
                    grabOffset = { x: pointer.x - points[grabbed].x, y: pointer.y - points[grabbed].y };
                }
                if (!lifted) {
                    const moved = pointer.x - anchorX;
                    if (moved * facing > 0) anchorX = pointer.x;
                    else if (Math.abs(moved) > 16 * scale && !turn) {
                        startTurn();
                        anchorX = pointer.x;
                    }
                }
            }

            const ground = groundY();

            points.forEach((pt, i) => {
                if (homing) {
                    pt.px = pt.x;
                    pt.py = pt.y;
                    pt.x += (home[i].x - pt.x) * 0.16;
                    pt.y += (home[i].y - pt.y) * 0.16;
                } else if (i === grabbed) {
                    pt.px = pt.x;
                    pt.py = pt.y;
                    let targetX = pointer.x - grabOffset.x;
                    if (!lifted) {
                        targetX = pt.x + (pointer.x - lastPointerX);
                        let low = -Infinity;
                        let high = Infinity;
                        points.forEach((q, j) => {
                            const rel = q.x - pt.x;
                            low = Math.max(low, marginOf(j) - rel);
                            high = Math.min(high, width - marginOf(j) - rel);
                        });
                        if (low <= high) targetX = Math.min(Math.max(targetX, low), high);
                    }
                    lastPointerX = pointer.x;
                    pt.x = targetX;
                    pt.y = lifted ? pointer.y - grabOffset.y : ground;
                } else {
                    const onGround = pt.y >= ground - 0.5;
                    const vx = Math.max(-40, Math.min(40, (pt.x - pt.px) * (onGround ? 0.82 : 0.995)));
                    const vy = Math.max(-40, Math.min(40, (pt.y - pt.py) * 0.995));
                    pt.px = pt.x;
                    pt.py = pt.y;
                    pt.x += vx;
                    pt.y += vy + (lifted || floor !== null ? gravity : 0);
                }
            });

            if (!homing) {
                for (let k = 0; k < 12; k++) {
                    for (let i = 0; i < LINKS; i++) {
                        const a = points[i];
                        const b = points[i + 1];
                        const dx = b.x - a.x;
                        const dy = b.y - a.y;
                        const d = Math.hypot(dx, dy) || 0.001;
                        const diff = (d - linkLength) / d;
                        const wa = i === grabbed ? 0 : i + 1 === grabbed ? 1 : 0.5;
                        const wb = i + 1 === grabbed ? 0 : i === grabbed ? 1 : 0.5;
                        a.x += dx * diff * wa;
                        a.y += dy * diff * wa;
                        b.x -= dx * diff * wb;
                        b.y -= dy * diff * wb;
                    }
                    for (let i = 0; i < LINKS - 1; i++) {
                        const a = points[i];
                        const c = points[i + 2];
                        const dx = c.x - a.x;
                        const dy = c.y - a.y;
                        const d = Math.hypot(dx, dy) || 0.001;
                        const min = linkLength * 1.8;
                        if (d < min) {
                            const diff = (d - min) / d;
                            const wa = i === grabbed ? 0 : i + 2 === grabbed ? 1 : 0.5;
                            const wc = i + 2 === grabbed ? 0 : i === grabbed ? 1 : 0.5;
                            a.x += dx * diff * wa;
                            a.y += dy * diff * wa;
                            c.x -= dx * diff * wc;
                            c.y -= dy * diff * wc;
                        }
                    }
                    points.forEach((pt, i) => {
                        const m = marginOf(i);
                        if (pt.x < m) {
                            pt.x = m;
                            if (pt.px < pt.x) pt.px = pt.x - 0.3 * scale;
                        } else if (pt.x > width - m) {
                            pt.x = width - m;
                            if (pt.px > pt.x) pt.px = pt.x + 0.3 * scale;
                        }
                        if (pt.y < margin) pt.y = margin;
                        if (!lifted && pt.y > ground) {
                            const vy = pt.y - pt.py;
                            pt.y = ground;
                            pt.py = ground + vy * 0.25;
                        }
                    });
                }
            }

            stepTurn();
            if (Math.abs(facing - flip) > 0.001) {
                flip += (facing - flip) * 0.2;
                if (Math.abs(facing - flip) < 0.01) flip = facing;
            }

            let motion = 0;
            points.forEach((pt) => {
                motion = Math.max(motion, Math.abs(pt.x - pt.px), Math.abs(pt.y - pt.py));
            });

            if (grabbed < 0 && !homing && floor !== null && !turn) {
                sinceDrop += 1;
                const touching = points.filter((pt) => pt.y >= ground - 1).length;
                if (touching >= 2) {
                    const target = linkLength * 1.96;
                    for (let i = 0; i < LINKS - 1; i++) {
                        const a = points[i];
                        const c = points[i + 2];
                        const dx = c.x - a.x;
                        const dy = c.y - a.y;
                        const d = Math.hypot(dx, dy) || 0.001;
                        if (d < target) {
                            const push = ((target - d) / d) * 0.03;
                            a.x -= dx * push;
                            a.y -= dy * push;
                            c.x += dx * push;
                            c.y += dy * push;
                        }
                    }
                }
                const ends = [points[0], points[LINKS]];
                const low = ends[0].y > ends[1].y ? ends[0] : ends[1];
                const high = low === ends[0] ? ends[1] : ends[0];
                const upright = low.y - high.y > linkLength * 2.5 && Math.abs(high.x - low.x) < linkLength * 0.8;
                if (upright && touching <= 1 && sinceDrop < 240) {
                    let lean = high.x - low.x;
                    if (Math.abs(lean) < linkLength * 0.2) lean = low.x > width / 2 ? -1 : 1;
                    const dir = Math.sign(lean);
                    points.forEach((pt) => {
                        if (pt.y < ground - 1) pt.px -= dir * 0.35 * scale;
                    });
                }
            } else {
                sinceDrop = 0;
            }

            const resting = grabbed < 0 && !homing && floor !== null && points.every((pt) => pt.y >= ground - 1);
            groundFrames = resting && motion < 0.6 ? groundFrames + 1 : 0;
            if (groundFrames > 18 && !isUpright() && !turn) {
                facing = -facing;
                groundFrames = 0;
            }

            if (homing) {
                const far = points.reduce((m, pt, i) => Math.max(m, Math.hypot(home[i].x - pt.x, home[i].y - pt.y)), 0);
                if (far < 0.6) {
                    placeHome();
                    homing = false;
                }
            }

            const settled = grabbed < 0 && !homing && !turn && motion < 0.04 && Math.abs(flip - facing) < 0.01 && (floor === null || isUpright());
            restFrames = settled ? restFrames + 1 : 0;
        };

        const STEP_MS = 1000 / 60;
        let lastTime = 0;
        let carry = 0;

        const frame = (now) => {
            carry += Math.min(now - lastTime, 100);
            lastTime = now;
            let steps = 0;
            while (carry >= STEP_MS && steps < 6) {
                simulate();
                carry -= STEP_MS;
                steps += 1;
            }
            if (steps === 6) carry = 0;
            render();
            updateCall();
            if (restFrames > 30) {
                running = false;
                return;
            }
            window.requestAnimationFrame(frame);
        };

        const start = () => {
            restFrames = 0;
            if (!running) {
                running = true;
                lastTime = performance.now();
                carry = STEP_MS;
                window.requestAnimationFrame(frame);
            }
        };

        const onDown = (event) => {
            if (!points.length) return;
            event.preventDefault();
            homing = false;
            const x = event.pageX;
            const y = event.pageY;
            let best = 0;
            let bestDist = Infinity;
            points.forEach((pt, i) => {
                const d = Math.hypot(pt.x - x, pt.y - y);
                if (d < bestDist) {
                    bestDist = d;
                    best = i;
                }
            });
            const ground = groundY();
            const onFloor = floor !== null && points.every((pt) => pt.y >= ground - 3);
            grabbed = best;
            lifted = !onFloor;
            if (lifted) floor = null;
            if (onFloor && !isUpright()) facing = -facing;
            grabStartY = y;
            anchorX = x;
            lastPointerX = x;
            grabOffset = { x: x - points[best].x, y: y - points[best].y };
            pointer = { x, y, cx: event.clientX, cy: event.clientY };
            dog.classList.add("is-lifted");
            try {
                event.currentTarget.setPointerCapture(event.pointerId);
            } catch {
            }
            start();
        };

        const onMove = (event) => {
            if (grabbed < 0) return;
            pointer.cx = event.clientX;
            pointer.cy = event.clientY;
        };

        const onUp = () => {
            if (grabbed < 0) return;
            grabbed = -1;
            if (lifted) floor = findFloor();
            lifted = false;
            dog.classList.remove("is-lifted");
            start();
        };

        [head, ...segments].forEach((part) => {
            part.addEventListener("pointerdown", onDown);
            part.addEventListener("pointermove", onMove);
            part.addEventListener("pointerup", onUp);
            part.addEventListener("pointercancel", onUp);
            part.addEventListener("lostpointercapture", onUp);
        });

        if (callButton) {
            callButton.addEventListener("click", () => {
                computeHome();
                homing = true;
                start();
            });
        }

        const layout = (reset) => {
            setSizes();
            sizeLayer();
            const wasHome = !placed || (points.length && Math.hypot(points[0].x - home[0].x, points[0].y - home[0].y) < 2);
            computeHome();
            if (reset || wasHome) {
                placeHome();
            } else if (grabbed < 0) {
                floor = findFloor();
                start();
            }
            render();
            updateCall();
        };

        let lastWidth = window.innerWidth;
        window.addEventListener("resize", () => {
            const widthChanged = window.innerWidth !== lastWidth;
            lastWidth = window.innerWidth;
            layout(widthChanged);
        });
        window.addEventListener("load", () => layout(false));
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => layout(false));
        if ("ResizeObserver" in window) new ResizeObserver(() => sizeLayer()).observe(document.body);
        layout(true);
    }

    const sticky = document.getElementById("stickyBuy");
    const heroButton = document.getElementById("addToCart");
    if (sticky && heroButton && "IntersectionObserver" in window) {
        const stickyButton = sticky.querySelector("button");
        const watched = [heroButton, document.getElementById("pirkt"), document.querySelector(".bk-footer")].filter(Boolean);
        const visible = new Map();

        const refresh = () => {
            const anyVisible = watched.some((el) => visible.get(el));
            const pastHero = heroButton.getBoundingClientRect().bottom < 0;
            const show = !anyVisible && pastHero;
            sticky.classList.toggle("is-visible", show);
            if (stickyButton) stickyButton.tabIndex = show ? 0 : -1;
        };

        const watcher = new IntersectionObserver((entries) => {
            for (const entry of entries) visible.set(entry.target, entry.isIntersecting);
            refresh();
        });
        watched.forEach((el) => watcher.observe(el));
    }
})();