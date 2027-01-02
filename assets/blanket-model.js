// Apply rotation to the layered blanket and optional 3D asset. The catalogue owns its source.
const stage = document.getElementById("sheet-stage");
const rig = document.getElementById("sheet-rig");

function startBlanketFloat(stage) {
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let previous;
    let elapsed = 0;
    let pageActive = true;
    let inView = false;

    function tick(now) {
        elapsed = (elapsed + (previous === undefined ? 0 : now - previous)) % 4600;
        previous = now;
        const phase = elapsed / 4600 * Math.PI * 2;
        stage.style.setProperty("--blanket-float-y", `${-7 * (1 - Math.cos(phase))}px`);
        stage.style.setProperty("--blanket-float-tilt", `${0.65 * Math.sin(phase)}deg`);
        frame = requestAnimationFrame(tick);
    }

    function sync() {
        const procedural = ["css-3d", "layered"].includes(stage.dataset.viewer);
        const texturesReady = stage.dataset.textures !== "loading";
        if (pageActive && inView && !document.hidden && !reducedMotion.matches && procedural && texturesReady) {
            if (!frame) frame = requestAnimationFrame(tick);
        } else {
            cancelAnimationFrame(frame);
            frame = 0;
            previous = undefined;
            if (reducedMotion.matches) {
                elapsed = 0;
                stage.style.removeProperty("--blanket-float-y");
                stage.style.removeProperty("--blanket-float-tilt");
            }
        }
    }

    const viewport = new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        sync();
    });
    viewport.observe(stage);
    const observer = new MutationObserver(sync);
    const viewerAttributes = { attributes: true, attributeFilter: ["data-viewer", "data-textures"] };
    observer.observe(stage, viewerAttributes);
    reducedMotion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pagehide", () => {
        pageActive = false;
        inView = false;
        viewport.disconnect();
        observer.disconnect();
        sync();
    });
    window.addEventListener("pageshow", () => {
        pageActive = true;
        observer.observe(stage, viewerAttributes);
        sync();
    });
    sync();
}

if (stage && rig) {
    startBlanketFloat(stage);
    let rotX = 52;
    let rotZ = -24;
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let lastMove = 0;
    let velocityX = 0;
    let velocityZ = 0;
    let inertiaFrame = 0;
    let otherViewAngles;
    let zoom = 1;
    const touchPoints = new Map();
    let pinchDistance = 0;
    let activePointer = null;
    const isCssModel = () => stage.dataset.viewer === "css-3d";

    const zoomControls = document.createElement("div");
    zoomControls.className = "blanket-zoom-controls";
    zoomControls.setAttribute("role", "group");
    zoomControls.setAttribute("aria-label", "3D model zoom controls");
    function updateZoom(nextZoom) {
        zoom = Math.max(0.7, Math.min(3.3, nextZoom));
        stage._setBlanketZoom?.(zoom);
        rig.style.setProperty("--blanket-zoom", String(zoom));
    }
    function addZoomButton(icon, label, action) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = icon;
        button.title = label;
        button.setAttribute("aria-label", label);
        button.addEventListener("pointerdown", event => event.stopPropagation());
        button.addEventListener("click", event => {
            event.stopPropagation();
            action();
        });
        zoomControls.append(button);
    }
    addZoomButton("+", "Zoom In", () => updateZoom(zoom * 1.15));
    addZoomButton("−", "Zoom Out", () => updateZoom(zoom / 1.15));
    addZoomButton("⟲", "Reset View", resetView);
    stage.after(zoomControls);
    stage.addEventListener("wheel", event => {
        if (event.target.closest(".blanket-zoom-controls")) return;
        event.preventDefault();
        updateZoom(zoom * Math.exp(-event.deltaY * 0.001));
    }, { passive: false });
    stage.addEventListener("blanketproductchange", () => {
        endDrag();
        touchPoints.clear();
        pinchDistance = 0;
        resetView();
    });

    function resetView() {
        stopInertia();
        rotX = 52;
        rotZ = -24;
        updateZoom(1);
        applyRigTransform();
    }

    function stopInertia() {
        cancelAnimationFrame(inertiaFrame);
        inertiaFrame = 0;
        velocityX = velocityZ = 0;
    }

    window.addEventListener("pagehide", stopInertia);
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) stopInertia();
    });

    function spinAfterRelease() {
        let previous = performance.now();
        function glide(now) {
            const elapsed = Math.min(now - previous, 32);
            previous = now;
            rotX += velocityX * elapsed;
            rotZ += velocityZ * elapsed;
            const decay = Math.exp(-elapsed / 140);
            velocityX *= decay;
            velocityZ *= decay;
            applyRigTransform();
            if (Math.hypot(velocityX, velocityZ) > 0.012) {
                inertiaFrame = requestAnimationFrame(glide);
            } else {
                stopInertia();
            }
        }
        inertiaFrame = requestAnimationFrame(glide);
    }

    function tilt(delta) {
        if (isCssModel()) {
            rotX += delta;
            return;
        }
        const isModel = ["model", "loading"].includes(stage.dataset.viewer);
        rotX = Math.max(isModel ? 8 : 18, Math.min(isModel ? 172 : 76, rotX + delta));
    }
    function applyRigTransform() {
        stage.dataset.azimuth = rotZ;
        stage.dataset.inclination = rotX;
        stage.style.setProperty("--blanket-tilt", `${rotX}deg`);
        stage.style.setProperty("--blanket-orbit", `${rotZ}deg`);
        const fallbackTilt = Math.max(18, Math.min(76, rotX));
        rig.style.transform = `rotateX(calc(${fallbackTilt}deg + var(--blanket-float-tilt, 0deg))) rotateZ(${rotZ}deg)`;
        stage.dispatchEvent(new Event("blanketrotate"));
    }

    stage.addEventListener('pointerdown', (e) => {
        if (e.target.closest(".blanket-zoom-controls")) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (e.pointerType === "touch") {
            touchPoints.set(e.pointerId, [e.clientX, e.clientY]);
            if (touchPoints.size > 1) {
                isDragging = false;
                activePointer = null;
                stage.classList.remove("is-dragging");
                stopInertia();
                const [a, b] = [...touchPoints.values()];
                pinchDistance = Math.hypot(a[0] - b[0], a[1] - b[1]);
                stage.setPointerCapture(e.pointerId);
                return;
            }
        }
        stopInertia();
        lastMove = performance.now();
        stage.classList.add("is-dragging");
        isDragging = true;
        activePointer = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;
        stage.setPointerCapture(e.pointerId);
    });

    stage.addEventListener('pointermove', (e) => {
        if (e.pointerType === "touch") {
            if (!touchPoints.has(e.pointerId)) return;
            touchPoints.set(e.pointerId, [e.clientX, e.clientY]);
            if (touchPoints.size > 1) {
                const [a, b] = [...touchPoints.values()];
                const distance = Math.hypot(a[0] - b[0], a[1] - b[1]);
                if (pinchDistance > 0) updateZoom(zoom * distance / pinchDistance);
                pinchDistance = distance;
                return;
            }
        }
        if (!isDragging || e.pointerId !== activePointer) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (isCssModel()) {
            const now = performance.now();
            const elapsed = Math.max(now - lastMove, 16);
            const speed = delta => Math.max(-0.7, Math.min(0.7, delta * 0.35 / elapsed));
            velocityX = speed(-dy);
            velocityZ = speed(dx);
            lastMove = now;
        }
        rotZ += dx * 0.35;
        tilt(-dy * 0.35);
        startX = e.clientX;
        startY = e.clientY;
        applyRigTransform();
    });

    function endDrag() {
        isDragging = false;
        activePointer = null;
        stage.classList.remove("is-dragging");
    }
    function finishPointer(event, cancelled = false) {
        if (event.pointerType === "touch") {
            const wasPinching = touchPoints.size > 1;
            if (!touchPoints.delete(event.pointerId)) return;
            pinchDistance = 0;
            if (touchPoints.size === 1) {
                const [[id, point]] = touchPoints;
                activePointer = id;
                startX = point[0];
                startY = point[1];
                isDragging = true;
                stage.classList.add("is-dragging");
                lastMove = performance.now();
                if (!stage.hasPointerCapture(id)) stage.setPointerCapture(id);
                return;
            }
            if (wasPinching || activePointer === event.pointerId) endDrag();
            return;
        }
        if (activePointer !== event.pointerId || !isDragging) return;
        endDrag();
        if (!cancelled && isCssModel() && performance.now() - lastMove < 85 &&
            Math.hypot(velocityX, velocityZ) > 0.012 &&
            !matchMedia("(prefers-reduced-motion: reduce)").matches) spinAfterRelease();
    }
    stage.addEventListener("pointerup", event => finishPointer(event));
    stage.addEventListener("pointercancel", event => finishPointer(event, true));
    stage.addEventListener("lostpointercapture", event => {
        if (event.pointerId === activePointer) endDrag();
    });
    stage.addEventListener("blanketviewchange", () => {
        endDrag();
        stopInertia();
        if (isCssModel() && !otherViewAngles) {
            otherViewAngles = [rotX, rotZ];
            rotX = 52;
            rotZ = -24;
        } else if (!isCssModel() && otherViewAngles) {
            [rotX, rotZ] = otherViewAngles;
            otherViewAngles = null;
        }
        applyRigTransform();
    });
    stage.addEventListener("keydown", event => {
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"].includes(event.key)) return;
        event.preventDefault();
        stopInertia();
        if (event.key === "Home") { resetView(); return; }
        if (event.key === "ArrowLeft") rotZ -= 5;
        if (event.key === "ArrowRight") rotZ += 5;
        if (event.key === "ArrowUp") tilt(5);
        if (event.key === "ArrowDown") tilt(-5);
        applyRigTransform();
    });
    applyRigTransform();
}
