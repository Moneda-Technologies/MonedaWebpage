// Apply rotation to the layered blanket and optional 3D asset. The catalogue owns its source.
const stage = document.getElementById("sheet-stage");
const rig = document.getElementById("sheet-rig");
if (stage && rig) {
    let rotX = 52;
    let rotZ = -24;
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    function applyRigTransform() {
        const viewer = stage.querySelector("model-viewer");
        stage.dataset.cameraOrbit = `${rotZ + 24}deg ${rotX}deg auto`;
        viewer?.setAttribute("camera-orbit", stage.dataset.cameraOrbit);
        rig.style.transform = `rotateX(${rotX}deg) rotateZ(${rotZ}deg)`;
    }

    stage.addEventListener('pointerdown', (e) => {
        if (!e.isPrimary || e.button !== 0) return;
        stage.classList.add("is-dragging");
        isDragging = true;
        startX = e.clientX;
        startY = e.clientY;
        stage.setPointerCapture(e.pointerId);
    });

    stage.addEventListener('pointermove', (e) => {
        if (!isDragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        rotZ += dx * 0.35;
        rotX = Math.max(18, Math.min(76, rotX - dy * 0.35));
        startX = e.clientX;
        startY = e.clientY;
        applyRigTransform();
    });

    stage.addEventListener('pointerup', () => { isDragging = false; stage.classList.remove('is-dragging'); });
    stage.addEventListener('pointercancel', () => { isDragging = false; stage.classList.remove('is-dragging'); });


    stage.addEventListener("lostpointercapture", () => {
        isDragging = false;
        stage.classList.remove("is-dragging");
    });
    stage.addEventListener("keydown", event => {
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"].includes(event.key)) return;
        event.preventDefault();
        if (event.key === "Home") { rotX = 52; rotZ = -24; }
        if (event.key === "ArrowLeft") rotZ -= 5;
        if (event.key === "ArrowRight") rotZ += 5;
        if (event.key === "ArrowUp") rotX = Math.min(76, rotX + 5);
        if (event.key === "ArrowDown") rotX = Math.max(18, rotX - 5);
        applyRigTransform();
    });
    applyRigTransform();
}
