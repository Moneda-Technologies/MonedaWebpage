// Published options and exact swatch fills from assets/m-pack-paper-sizes.svg.
const swatches = [
  [50, "#E6C8D7"],
  [75, "#A2D3C8"],
  [100, "#F1EABF"],
  [125, "#F9BF77"],
  [150, "#B69784"],
  [175, "#EA808D"],
  [200, "#75B04D"],
  [250, "#DC8E27"],
  [300, "#F5ED5F"],
  [350, "#C2CEBD"],
  [400, "#67C7D9"],
  [500, "#7A8D98"]
];

const selector = document.getElementById("mpack-thickness-selector");
const slider = selector.querySelector("#mpack-thickness");
const selected = selector.querySelector("#mpack-selected");
const micronValue = selector.querySelector("#mpack-micron");
const metricValue = selector.querySelector("#mpack-metric");
const thouValue = selector.querySelector("#mpack-thou");
const largeValue = selector.querySelector("#mpack-large-value");
const ticks = selector.querySelector(".mpack-selector-ticks");
const enquire = selector.querySelector("#mpack-enquire");

function updateEnquiry() {
  const [microns] = swatches[slider.valueAsNumber];
  const url = new URL("../index.html", import.meta.url);
  url.searchParams.set("mpackMicrons", microns);
  url.searchParams.set("mpackWidth", parseInt(selector.querySelector("#mpack-width").value, 10));
  url.hash = "contact";
  enquire.href = url.href;
}

function updateThickness() {
  const index = slider.valueAsNumber;
  const [microns, color] = swatches[index];
  const label = `${microns} µm`;

  selector.style.setProperty("--mpack-accent", color);
  slider.style.setProperty("--mpack-progress", `${100 * index / (swatches.length - 1)}%`);
  slider.setAttribute("aria-valuetext", label);
  selected.value = label;
  micronValue.textContent = label;
  // The diagram misprints the 75 µm metric label. Convert from the published µm.
  metricValue.textContent = (microns / 1000).toFixed(3);
  thouValue.textContent = `≈${Math.round(microns / 25.4)}`;
  largeValue.textContent = microns;
  updateEnquiry();
}

slider.max = swatches.length - 1;
ticks.replaceChildren(
  ...swatches.map(() => document.createElement("span"))
);
slider.addEventListener("input", updateThickness);
updateThickness();

const widthValue = selector.querySelector("#mpack-width");
const widthButtons = selector.querySelectorAll(".mpack-selector-width-options button");
for (const button of widthButtons) {
  button.addEventListener("click", () => {
    for (const option of widthButtons) {
      option.setAttribute("aria-pressed", String(option === button));
    }
    widthValue.value = button.textContent;
    updateEnquiry();
  });
}
