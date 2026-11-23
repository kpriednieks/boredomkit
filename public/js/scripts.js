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

    let audioCtx = null;
    let noiseBuffer = null;
    const playClick = (freq, gainValue) => {
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            if (!audioCtx) {
                audioCtx = new Ctx();
                const length = Math.floor(audioCtx.sampleRate * 0.03);
                noiseBuffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
                const data = noiseBuffer.getChannelData(0);
                for (let i = 0; i < length; i++) {
                    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 5);
                }
            }
            if (audioCtx.state === "suspended") audioCtx.resume();
            const source = audioCtx.createBufferSource();
            source.buffer = noiseBuffer;
            const filter = audioCtx.createBiquadFilter();
            filter.type = "bandpass";
            filter.frequency.value = freq * (0.85 + Math.random() * 0.3);
            filter.Q.value = 1.4;
            const gain = audioCtx.createGain();
            gain.gain.value = gainValue;
            source.connect(filter).connect(gain).connect(audioCtx.destination);
            source.start();
        } catch {
        }
    };
    const buzz = () => {
        if (navigator.vibrate) navigator.vibrate(8);
    };

    const track = document.getElementById("fidgetTrack");
    if (track) {
        const cards = [...track.querySelectorAll(".bk-fcard")];
        const dots = [...document.querySelectorAll("#fidgetDots button")];
        const arrows = [...document.querySelectorAll(".bk-carousel-arrow")];
        let active = -1;
        let ticking = false;

        const centerOf = (card) => card.offsetLeft + card.offsetWidth / 2;

        const update = () => {
            ticking = false;
            const mid = track.scrollLeft + track.clientWidth / 2;
            let best = 0;
            let bestDistance = Infinity;
            cards.forEach((card, i) => {
                const offset = centerOf(card) - mid;
                const d = Math.abs(offset) / (card.offsetWidth + 20);
                const t = Math.min(d, 1);
                card.style.transformOrigin = offset > 0 ? "left 40%" : "right 40%";
                card.style.opacity = String(1 - 0.55 * t);
                card.style.transform = reduceMotion || t < 0.002 ? "" : `scale(${1 - 0.12 * t})`;
                if (d < bestDistance) {
                    bestDistance = d;
                    best = i;
                }
            });
            if (best === active) return;
            active = best;
            cards.forEach((card, i) => {
                const on = i === active;
                card.classList.toggle("is-active", on);
                card.querySelectorAll("button").forEach((el) => {
                    el.tabIndex = on ? 0 : -1;
                });
            });
            dots.forEach((dot, i) => dot.setAttribute("aria-current", i === active ? "true" : "false"));
            if (arrows[0]) arrows[0].disabled = active === 0;
            if (arrows[1]) arrows[1].disabled = active === cards.length - 1;
            track.dispatchEvent(new CustomEvent("fidget:change", { detail: active }));
        };

        const go = (i) => {
            const card = cards[Math.max(0, Math.min(i, cards.length - 1))];
            track.scrollTo({ left: centerOf(card) - track.clientWidth / 2, behavior: reduceMotion ? "auto" : "smooth" });
        };

        track.addEventListener("scroll", () => {
            if (!ticking) {
                ticking = true;
                window.requestAnimationFrame(update);
            }
        }, { passive: true });

        cards.forEach((card, i) => {
            card.addEventListener("click", (event) => {
                if (i !== active) {
                    event.preventDefault();
                    go(i);
                }
            });
        });
        dots.forEach((dot, i) => dot.addEventListener("click", () => go(i)));
        arrows.forEach((arrow) => arrow.addEventListener("click", () => go(active + Number(arrow.dataset.step))));
        track.addEventListener("keydown", (event) => {
            if (event.target !== track) return;
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                go(active + (event.key === "ArrowRight" ? 1 : -1));
            }
        });
        window.addEventListener("resize", () => {
            update();
            track.scrollTo({ left: centerOf(cards[active]) - track.clientWidth / 2 });
        });
        update();
    }

    document.querySelectorAll(".bk-vswitch").forEach((group) => {
        const buttons = [...group.querySelectorAll("button")];
        const target = group.dataset.for ? document.getElementById(group.dataset.for) : null;
        buttons.forEach((button, i) => {
            button.addEventListener("click", () => {
                if (button.getAttribute("aria-pressed") === "true") return;
                buttons.forEach((b) => b.setAttribute("aria-pressed", b === button ? "true" : "false"));
                group.dataset.side = String(i);
                if (target && button.dataset.set) {
                    button.dataset.set.split(",").forEach((pair) => {
                        const [name, value] = pair.split(":");
                        target.style.setProperty(name.trim(), value.trim());
                    });
                }
                playClick(1500, 0.25);
            });
        });
    });

    const keyCount = document.getElementById("keyCount");
    const keys = document.querySelectorAll(".bk-key");
    if (keys.length) {
        let clicks = 0;
        const press = (key) => {
            if (key.classList.contains("is-down")) return;
            key.classList.add("is-down");
            clicks += 1;
            if (keyCount) keyCount.textContent = "Klikšķi: " + clicks;
            playClick(2500, 0.4);
            buzz();
        };
        const release = (key) => key.classList.remove("is-down");
        keys.forEach((key) => {
            key.addEventListener("pointerdown", (event) => {
                event.preventDefault();
                press(key);
            });
            ["pointerup", "pointerleave", "pointercancel"].forEach((type) => key.addEventListener(type, () => release(key)));
            key.addEventListener("keydown", (event) => {
                if ((event.key === " " || event.key === "Enter") && !event.repeat) {
                    event.preventDefault();
                    press(key);
                }
            });
            key.addEventListener("keyup", (event) => {
                if (event.key === " " || event.key === "Enter") release(key);
            });
        });
    }

    const ball = document.getElementById("stressBall");
    if (ball) {
        const body = ball.querySelector(".bk-ball-body");
        let held = false;
        const squeeze = () => {
            if (held) return;
            held = true;
            ball.classList.remove("is-wobble");
            ball.classList.add("is-squished");
            playClick(500, 0.3);
            buzz();
        };
        const letGo = () => {
            if (!held) return;
            held = false;
            ball.classList.remove("is-squished");
            if (!reduceMotion) {
                void body.offsetWidth;
                ball.classList.add("is-wobble");
            }
        };
        ball.addEventListener("pointerdown", (event) => {
            event.preventDefault();
            try {
                ball.setPointerCapture(event.pointerId);
            } catch {
            }
            squeeze();
        });
        ["pointerup", "pointercancel", "lostpointercapture"].forEach((type) => ball.addEventListener(type, letGo));
        ball.addEventListener("keydown", (event) => {
            if ((event.key === " " || event.key === "Enter") && !event.repeat) {
                event.preventDefault();
                squeeze();
            }
        });
        ball.addEventListener("keyup", (event) => {
            if (event.key === " " || event.key === "Enter") letGo();
        });
        body.addEventListener("animationend", () => ball.classList.remove("is-wobble"));
    }

    const knob = document.getElementById("sliderKnob");
    if (knob) {
        const rail = knob.parentElement;
        let on = false;
        let x = 0;
        let dragging = false;
        let moved = false;
        let startX = 0;
        let startPos = 0;

        const limits = () => {
            const pad = (rail.clientHeight - knob.offsetHeight) / 2;
            return [pad, rail.clientWidth - knob.offsetWidth - pad];
        };
        const setX = (value) => {
            x = value;
            knob.style.setProperty("--knob-x", x + "px");
        };
        const snap = (state, sound) => {
            const [min, max] = limits();
            const changed = state !== on;
            on = state;
            knob.setAttribute("aria-checked", on ? "true" : "false");
            knob.classList.add("is-snapping");
            setX(on ? max : min);
            if (changed && sound) {
                playClick(1800, 0.45);
                buzz();
            }
        };

        knob.addEventListener("pointerdown", (event) => {
            event.preventDefault();
            dragging = true;
            moved = false;
            startX = event.clientX;
            startPos = x;
            knob.classList.remove("is-snapping");
            knob.classList.add("is-dragging");
            try {
                knob.setPointerCapture(event.pointerId);
            } catch {
            }
        });
        knob.addEventListener("pointermove", (event) => {
            if (!dragging) return;
            const dx = event.clientX - startX;
            if (Math.abs(dx) > 3) moved = true;
            const [min, max] = limits();
            setX(Math.min(Math.max(startPos + dx, min), max));
        });
        const end = () => {
            if (!dragging) return;
            dragging = false;
            knob.classList.remove("is-dragging");
            const [min, max] = limits();
            if (moved) snap(x > (min + max) / 2, true);
            else snap(!on, true);
        };
        knob.addEventListener("pointerup", end);
        knob.addEventListener("pointercancel", end);
        knob.addEventListener("click", (event) => {
            if (event.detail === 0) snap(!on, true);
        });
        knob.addEventListener("keydown", (event) => {
            if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                event.preventDefault();
                event.stopPropagation();
                snap(event.key === "ArrowRight", true);
            }
        });
        const place = () => {
            knob.classList.remove("is-snapping");
            const [min, max] = limits();
            setX(on ? max : min);
        };
        if ("ResizeObserver" in window) new ResizeObserver(place).observe(rail);
        place();
    }

    const animalStage = document.getElementById("animalStage");
    if (animalStage) {
        const LINKS = 5;
        const LINK = 30;
        const SEG = { w: 40, h: 82, ox: 20, oy: 35 };
        const HEAD = { w: 86, h: 80, ox: 10, oy: 42 };
        const FOOT = 38;
        const svgNs = "http://www.w3.org/2000/svg";

        const species = (name) => {
            const c = name === "hippo"
                ? { base: "#8f63d2", tone: "#7a4fc0", edge: "#5d3a9b" }
                : { base: "#ff8326", tone: "#ec6f1c", edge: "#c9580f" };
            const line = `stroke="${c.edge}" stroke-width="1.1" stroke-linejoin="round"`;
            const leg = (h, x) => {
                const y1 = 35 + h / 2 - 9;
                const y2 = 35 + FOOT - 7;
                const d = `M${x} ${y1} L${x + 15} ${y2}`;
                return `<path d="${d}" stroke="${c.edge}" stroke-width="16.2" stroke-linecap="round"/><ellipse cx="${x + 18}" cy="${y2 + 1.5}" rx="9.6" ry="6.6" fill="${c.edge}"/><path d="${d}" stroke="${c.base}" stroke-width="14" stroke-linecap="round"/><ellipse cx="${x + 18}" cy="${y2 + 1.5}" rx="8.5" ry="5.5" fill="${c.base}"/>`;
            };
            const body = (h, legX) => `${legX === null ? "" : leg(h, legX)}<rect x="4.5" y="${35 - h / 2}" width="31" height="${h}" rx="${h * 0.3}" fill="${c.base}" ${line}/>`;
            const cone = `<path d="M6 25 Q4 35 6 45 L34 53 Q37.5 35 34 17 Z" fill="${c.base}" ${line}/>`;
            const nub = name === "dragon"
                ? `<path d="M36 26 L17 27 A8 8 0 0 0 17 43 L36 44 Q38 35 36 26 Z" fill="${c.base}" ${line}/>`
                : `<path d="M36 28 L22 29.5 A6 6 0 0 0 22 40.5 L36 42 Q38 35 36 28 Z" fill="${c.base}" ${line}/>`;
            const head = name === "dragon"
                ? `<path d="M15 31 Q4 16 6 9 Q16 16 25 25 Z" fill="${c.tone}" ${line}/><path d="M22 24 Q16 9 20 3 Q28 12 32 21 Z" fill="${c.tone}" ${line}/><path d="M34 20 Q37 9 44 11 Q44 18 41 24 Z" fill="${c.tone}" ${line}/><ellipse cx="58" cy="48" rx="18" ry="10" fill="${c.tone}" ${line}/><circle cx="33" cy="42" r="24" fill="${c.base}" ${line}/><circle cx="45" cy="36" r="4" fill="${c.tone}"/><circle cx="71.5" cy="44.5" r="1.7" fill="${c.edge}"/>`
                : `<circle cx="23" cy="18" r="5.2" fill="${c.tone}" ${line}/><circle cx="33" cy="16" r="4.6" fill="${c.tone}" ${line}/><circle cx="31" cy="41" r="25" fill="${c.base}" ${line}/><rect x="40" y="30" width="40" height="34" rx="15" fill="${c.tone}" ${line}/><circle cx="42" cy="27" r="3.6" fill="${c.tone}"/><ellipse cx="73" cy="36" rx="2" ry="1.6" fill="${c.edge}"/>`;
            return { parts: [body(46, 14), body(44, null), body(42, 6), cone, nub], head };
        };

        const animal = document.createElement("div");
        animal.className = "bk-animal";
        animal.setAttribute("aria-hidden", "true");
        animalStage.append(animal);

        const makePart = (box) => {
            const el = document.createElement("div");
            el.className = "bk-animal-part";
            const svg = document.createElementNS(svgNs, "svg");
            svg.setAttribute("viewBox", `0 0 ${box.w} ${box.h}`);
            el.append(svg);
            return el;
        };
        const segments = Array.from({ length: LINKS }, () => makePart(SEG));
        const head = makePart(HEAD);
        for (let i = LINKS - 1; i >= 0; i--) animal.append(segments[i]);
        animal.append(head);

        const draw = (name) => {
            const sp = species(name);
            segments.forEach((seg, i) => {
                seg.firstChild.innerHTML = sp.parts[i];
            });
            head.firstChild.innerHTML = sp.head;
        };

        let scale = 1;
        let linkLength = LINK;
        let points = [];
        let home = [];
        let grabbed = -1;
        let lifted = false;
        let grabStartY = 0;
        let anchorX = 0;
        let lastPointerX = 0;
        let grabOffset = { x: 0, y: 0 };
        let pointer = { x: 0, y: 0, cx: 0, cy: 0 };
        let running = false;
        let restFrames = 0;
        let groundFrames = 0;
        let sinceDrop = 0;
        let floppy = 0;
        let facing = 1;
        let flip = 1;
        let turn = null;

        const width = () => animalStage.clientWidth;
        const height = () => animalStage.clientHeight;

        const size = (el, box) => {
            el.style.width = box.w * scale + "px";
            el.style.height = box.h * scale + "px";
            el.style.transformOrigin = `${box.ox * scale}px ${box.oy * scale}px`;
        };

        const setSizes = () => {
            scale = Math.min(Math.max(width() / 330, 0.7), 1.2);
            linkLength = LINK * scale;
            size(head, HEAD);
            segments.forEach((seg) => size(seg, SEG));
        };

        const marginOf = (i) => (i === 0 ? 70 : i === LINKS ? 20 : 30) * scale;

        const isUpright = () => {
            const dx = points[0].x - points[LINKS].x;
            if (Math.abs(dx) < linkLength * 0.5) return true;
            return Math.sign(dx) === facing;
        };

        const groundY = () => height() - (isUpright() ? FOOT + 3 : 26) * scale;

        const computeHome = () => {
            const back = 16;
            const span = (back + LINKS * LINK + HEAD.w - HEAD.ox) * scale;
            const headX = (width() - span) / 2 + (back + LINKS * LINK) * scale;
            const y = height() - (FOOT + 3) * scale;
            home = [];
            for (let i = 0; i <= LINKS; i++) home.push({ x: headX - i * linkLength, y });
        };

        const placeHome = () => {
            points = home.map((h) => ({ x: h.x, y: h.y, px: h.x, py: h.y }));
            facing = 1;
            flip = 1;
            turn = null;
            animal.style.transform = "";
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
                    let shift = 0;
                    points.forEach((pt, i) => {
                        const m = marginOf(i);
                        if (pt.x + shift > width() - m) shift = width() - m - pt.x;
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
            animal.style.transform = turn ? `translate(${turn.ax}px, 0) scale(${Math.max(turn.s, 0.001)}, 1) translate(${-turn.ax}px, 0)` : "";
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

        const simulate = () => {
            const w = width();
            const margin = 18 * scale;
            const gravity = 0.55 * scale;

            if (grabbed >= 0) {
                const r = animalStage.getBoundingClientRect();
                pointer.x = pointer.cx - r.left;
                pointer.y = pointer.cy - r.top;
                if (!lifted && pointer.y < grabStartY - 22 * scale) {
                    lifted = true;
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
                if (i === grabbed) {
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
                            high = Math.min(high, w - marginOf(j) - rel);
                        });
                        if (low <= high) targetX = Math.min(Math.max(targetX, low), high);
                    }
                    lastPointerX = pointer.x;
                    pt.x = targetX;
                    pt.y = lifted ? Math.min(Math.max(pointer.y - grabOffset.y, margin), ground) : ground;
                } else {
                    const onGround = pt.y >= ground - 0.5;
                    const vx = Math.max(-40, Math.min(40, (pt.x - pt.px) * (onGround ? 0.82 : 0.995)));
                    const vy = Math.max(-40, Math.min(40, (pt.y - pt.py) * 0.995));
                    pt.px = pt.x;
                    pt.py = pt.y;
                    pt.x += vx;
                    pt.y += vy + gravity;
                }
            });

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
                for (let i = 0; i < (floppy > 0 ? 0 : LINKS - 1); i++) {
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
                    } else if (pt.x > w - m) {
                        pt.x = w - m;
                        if (pt.px > pt.x) pt.px = pt.x + 0.3 * scale;
                    }
                    if (pt.y < margin) pt.y = margin;
                    if (pt.y > ground) {
                        const vy = pt.y - pt.py;
                        pt.y = ground;
                        pt.py = ground + vy * 0.25;
                    }
                });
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

            if (grabbed < 0 && !turn) {
                sinceDrop += 1;
                const touching = points.filter((pt) => pt.y >= ground - 1).length;
                const raised = points.filter((pt) => pt.y < ground - linkLength * 0.4);
                if (floppy > 0) {
                    floppy -= 1;
                } else if (raised.length && touching >= 1 && motion < 1 && sinceDrop > 60) {
                    floppy = 45;
                } else if (touching >= 2 || (touching >= 1 && sinceDrop > 20)) {
                    const target = linkLength * 1.96;
                    const strength = raised.length && motion < 1.5 ? 0.08 : 0.04;
                    for (let i = 0; i < LINKS - 1; i++) {
                        const a = points[i];
                        const c = points[i + 2];
                        const dx = c.x - a.x;
                        const dy = c.y - a.y;
                        const d = Math.hypot(dx, dy) || 0.001;
                        if (d < target) {
                            const push = ((target - d) / d) * strength;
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
                const standing = low.y - high.y > linkLength * 2.5 && Math.abs(high.x - low.x) < linkLength * 0.8;
                if (standing && touching <= 2 && motion < 1.5) {
                    let lean = high.x - low.x;
                    if (Math.abs(lean) < linkLength * 0.2) lean = low.x > w / 2 ? -1 : 1;
                    const dir = Math.sign(lean);
                    raised.forEach((pt) => {
                        pt.px -= dir * 0.35 * scale;
                    });
                }
            } else {
                sinceDrop = 0;
                floppy = 0;
            }

            const resting = grabbed < 0 && points.every((pt) => pt.y >= ground - 1);
            groundFrames = resting && motion < 0.6 ? groundFrames + 1 : 0;
            if (groundFrames > 18 && !isUpright() && !turn) {
                facing = -facing;
                groundFrames = 0;
            }

            const flat = points.every((pt) => pt.y >= ground - linkLength * 0.4) || sinceDrop > 600;
            const settled = grabbed < 0 && !turn && motion < 0.04 && Math.abs(flip - facing) < 0.01 && isUpright() && flat;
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
            const r = animalStage.getBoundingClientRect();
            const x = event.clientX - r.left;
            const y = event.clientY - r.top;
            let best = 0;
            let bestDist = Infinity;
            points.forEach((pt, i) => {
                const d = Math.hypot(pt.x - x, pt.y - y);
                if (d < bestDist) {
                    bestDist = d;
                    best = i;
                }
            });
            const onFloor = points.every((pt) => pt.y >= groundY() - 3);
            grabbed = best;
            lifted = !onFloor;
            if (onFloor && !isUpright()) facing = -facing;
            grabStartY = y;
            anchorX = x;
            lastPointerX = x;
            grabOffset = { x: x - points[best].x, y: y - points[best].y };
            pointer = { x, y, cx: event.clientX, cy: event.clientY };
            animal.classList.add("is-lifted");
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
            lifted = false;
            animal.classList.remove("is-lifted");
            start();
        };

        [head, ...segments].forEach((part) => {
            part.addEventListener("pointerdown", onDown);
            part.addEventListener("pointermove", onMove);
            part.addEventListener("pointerup", onUp);
            part.addEventListener("pointercancel", onUp);
            part.addEventListener("lostpointercapture", onUp);
        });

        const layout = () => {
            setSizes();
            computeHome();
            placeHome();
            render();
        };

        let currentSpecies = "dragon";
        document.querySelectorAll(".bk-vswitch [data-species]").forEach((button) => {
            button.addEventListener("click", () => {
                if (button.dataset.species === currentSpecies) return;
                currentSpecies = button.dataset.species;
                draw(currentSpecies);
                grabbed = -1;
                layout();
            });
        });

        draw("dragon");
        let lastWidth = 0;
        const resize = () => {
            if (animalStage.clientWidth === lastWidth) return;
            lastWidth = animalStage.clientWidth;
            layout();
        };
        if ("ResizeObserver" in window) new ResizeObserver(resize).observe(animalStage);
        resize();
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