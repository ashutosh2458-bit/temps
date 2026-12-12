const canvas = document.getElementById("drawing-canvas");
const canvasWrap = canvas.parentElement;
const canvasStage = document.querySelector(".canvas-stage");
const eraserCursor = document.getElementById("eraser-cursor");
const context = canvas.getContext("2d", { alpha: false });
const status = document.getElementById("download-status");
const sizeInput = document.getElementById("brush-size");
const sizeOutput = document.getElementById("brush-size-value");
const customColorInput = document.getElementById("custom-color");
const canvasTabButton = document.getElementById("canvas-tab");
const brushSizePanel = document.getElementById("brush-size-panel");
const palettePanel = document.getElementById("palette-panel");
const canvasSizePanel = document.getElementById("canvas-size-panel");
const canvasWidthInput = document.getElementById("canvas-width");
const canvasHeightInput = document.getElementById("canvas-height");
const canvasUnitInput = document.getElementById("canvas-unit");
const canvasPpiInput = document.getElementById("canvas-ppi");
const canvasResolutionRow = document.getElementById("canvas-resolution-row");
const canvasSizeStatus = document.getElementById("canvas-size-status");
const canvasSizeHeader = document.getElementById("canvas-size-header");
const canvasSizeLabel = document.getElementById("canvas-size-label");

let wasm;
let drawing = false;
let activeTool = "brush";
let activePanel = "brush";
let activeEraserShape = "round";
let lastCanvasUnit = "px";

function rgbFromHex(hex) {
  const value = hex.replace("#", "");
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

function canvasDot(x, y, size, red, green, blue, erasing, shape) {
  const radius = Math.max(size / 2, 0.5);
  context.fillStyle = erasing ? "#FFFFFF" : `rgb(${red}, ${green}, ${blue})`;
  if (erasing && shape === 1) {
    context.fillRect(x - radius, y - radius, size, size);
    return;
  }
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

function canvasSegment(
  startX,
  startY,
  endX,
  endY,
  size,
  red,
  green,
  blue,
  erasing,
  shape,
) {
  context.strokeStyle = erasing ? "#FFFFFF" : `rgb(${red}, ${green}, ${blue})`;
  context.lineWidth = Math.max(size, 1);
  context.lineCap = erasing && shape === 1 ? "square" : "round";
  context.lineJoin = erasing && shape === 1 ? "bevel" : "round";
  context.beginPath();
  context.moveTo(startX, startY);
  context.lineTo(endX, endY);
  context.stroke();
}

function setPressed(button, active, baseClass) {
  button.className = active ? `${baseClass} active` : baseClass;
  button.setAttribute("aria-pressed", active ? "true" : "false");
}

function setPanel(panel) {
  const brushButton = document.getElementById("brush-tool");
  const eraserButton = document.getElementById("eraser-tool");
  const shapePanel = document.getElementById("eraser-shape-panel");
  const panelTitle = document.getElementById("tool-panel-title");
  const sizeHeading = document.getElementById("size-heading");

  activePanel = panel;
  setPressed(brushButton, panel === "brush", "tool-button");
  setPressed(eraserButton, panel === "eraser", "tool-button");
  setPressed(
    canvasTabButton,
    panel === "canvas",
    "tool-button canvas-tab-button",
  );
  panelTitle.textContent =
    panel === "canvas" ? "Canvas" : panel === "brush" ? "Brush" : "Eraser";
  sizeHeading.textContent = panel === "eraser" ? "Eraser size" : "Brush size";
  brushSizePanel.hidden = panel === "canvas";
  palettePanel.hidden = panel === "canvas";
  shapePanel.hidden = panel !== "eraser";
  canvasSizePanel.hidden = panel !== "canvas";
}

function chooseTool(tool) {
  activeTool = tool;
  setPanel(tool);
  canvasWrap.classList.toggle("eraser-active", tool === "eraser");
  eraserCursor.hidden = true;
  wasm.set_tool(tool === "brush" ? 0 : 1);
}

function chooseShape(shape) {
  const roundButton = document.getElementById("shape-round");
  const squareButton = document.getElementById("shape-square");
  setPressed(roundButton, shape === "round", "shape-choice");
  setPressed(squareButton, shape === "square", "shape-choice");
  activeEraserShape = shape;
  eraserCursor.classList.toggle("square", shape === "square");
  wasm.set_eraser_shape(shape === "round" ? 0 : 1);
}

function applyBrushColor(hex) {
  const normalizedHex = hex.toUpperCase();
  const [red, green, blue] = rgbFromHex(normalizedHex);
  wasm.set_brush_color(red, green, blue);
  customColorInput.value = normalizedHex;
  document
    .getElementById("current-color-dot")
    .style.setProperty("--current-color", normalizedHex);
  document.getElementById("current-color-value").textContent = normalizedHex;
}

function pointOnCanvas(event) {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - bounds.left) * (canvas.width / bounds.width),
    y: (event.clientY - bounds.top) * (canvas.height / bounds.height),
  };
}

function updateEraserCursor(event) {
  const bounds = canvas.getBoundingClientRect();
  const insideCanvas =
    event.clientX >= bounds.left &&
    event.clientX <= bounds.right &&
    event.clientY >= bounds.top &&
    event.clientY <= bounds.bottom;
  if (activeTool !== "eraser" || !insideCanvas) {
    eraserCursor.hidden = true;
    return;
  }

  const cssSize = Number(sizeInput.value) * (bounds.width / canvas.width);
  eraserCursor.style.width = `${cssSize}px`;
  eraserCursor.style.height = `${cssSize}px`;
  eraserCursor.style.left = `${event.clientX - bounds.left}px`;
  eraserCursor.style.top = `${event.clientY - bounds.top}px`;
  eraserCursor.classList.toggle("square", activeEraserShape === "square");
  eraserCursor.hidden = false;
}

function pixelsPerUnit(unit, ppi) {
  if (unit === "in") return ppi;
  if (unit === "cm") return ppi / 2.54;
  if (unit === "mm") return ppi / 25.4;
  return 1;
}

function currentPpi() {
  const ppi = Number(canvasPpiInput.value);
  return Number.isFinite(ppi) && ppi >= 24 && ppi <= 2400 ? ppi : 300;
}

function formatDimension(value, unit) {
  return unit === "px"
    ? String(Math.round(value))
    : String(Number(value.toFixed(2)));
}

function updateCanvasSizeLabels() {
  const unit = canvasUnitInput.value;
  const ppi = currentPpi();
  const factor = pixelsPerUnit(unit, ppi);
  const width = formatDimension(canvas.width / factor, unit);
  const height = formatDimension(canvas.height / factor, unit);
  const unitLabel = unit === "px" ? "px" : unit;
  const dimensionLabel = `${width} × ${height} ${unitLabel}`;
  const pixelLabel = `${canvas.width} × ${canvas.height} px`;

  canvasSizeHeader.textContent = dimensionLabel;
  canvasSizeLabel.textContent = pixelLabel;
  canvasSizeStatus.textContent = `Current size: ${dimensionLabel} (${pixelLabel})`;
  canvasSizeStatus.classList.remove("error");
}

function fitCanvasPreview() {
  const styles = window.getComputedStyle(canvasStage);
  const horizontalPadding =
    Number.parseFloat(styles.paddingLeft) +
    Number.parseFloat(styles.paddingRight);
  const availableWidth = Math.max(
    1,
    canvasStage.clientWidth - horizontalPadding,
  );
  const maxHeight = Math.max(1, Math.min(window.innerHeight * 0.68, 690));
  const scale = Math.min(
    availableWidth / canvas.width,
    maxHeight / canvas.height,
  );
  canvasWrap.style.width = `${Math.max(1, canvas.width * scale)}px`;
  canvasWrap.style.height = `${Math.max(1, canvas.height * scale)}px`;
}

function changeCanvasUnit() {
  const nextUnit = canvasUnitInput.value;
  const ppi = currentPpi();
  const previousFactor = pixelsPerUnit(lastCanvasUnit, ppi);
  const nextFactor = pixelsPerUnit(nextUnit, ppi);
  const enteredWidth = Number(canvasWidthInput.value);
  const enteredHeight = Number(canvasHeightInput.value);
  const widthPixels =
    Number.isFinite(enteredWidth) && enteredWidth > 0
      ? enteredWidth * previousFactor
      : canvas.width;
  const heightPixels =
    Number.isFinite(enteredHeight) && enteredHeight > 0
      ? enteredHeight * previousFactor
      : canvas.height;

  canvasWidthInput.value = formatDimension(widthPixels / nextFactor, nextUnit);
  canvasHeightInput.value = formatDimension(
    heightPixels / nextFactor,
    nextUnit,
  );
  lastCanvasUnit = nextUnit;
  canvasResolutionRow.hidden = nextUnit === "px";
  updateCanvasSizeLabels();
}

function applyCanvasSize() {
  const unit = canvasUnitInput.value;
  const enteredPpi = Number(canvasPpiInput.value);
  if (
    unit !== "px" &&
    (!Number.isFinite(enteredPpi) || enteredPpi < 24 || enteredPpi > 2400)
  ) {
    canvasSizeStatus.textContent =
      "Enter a print resolution from 24 to 2,400 PPI.";
    canvasSizeStatus.classList.add("error");
    return;
  }
  const ppi = unit === "px" ? 300 : enteredPpi;
  const widthValue = Number(canvasWidthInput.value);
  const heightValue = Number(canvasHeightInput.value);
  const factor = pixelsPerUnit(unit, ppi);

  if (
    !Number.isFinite(widthValue) ||
    !Number.isFinite(heightValue) ||
    widthValue <= 0 ||
    heightValue <= 0
  ) {
    canvasSizeStatus.textContent =
      "Enter a width and height greater than zero.";
    canvasSizeStatus.classList.add("error");
    return;
  }

  const nextWidth = Math.round(widthValue * factor);
  const nextHeight = Math.round(heightValue * factor);
  const maxDimension = 8192;
  const maxPixels = 16_000_000;
  if (
    nextWidth < 1 ||
    nextHeight < 1 ||
    nextWidth > maxDimension ||
    nextHeight > maxDimension ||
    nextWidth * nextHeight > maxPixels
  ) {
    canvasSizeStatus.textContent =
      "Canvas is too large. Use at most 8,192 px per side and 16 megapixels total.";
    canvasSizeStatus.classList.add("error");
    return;
  }

  if (nextWidth === canvas.width && nextHeight === canvas.height) {
    updateCanvasSizeLabels();
    canvasSizeStatus.textContent = "Canvas already has these dimensions.";
    return;
  }

  const previousWidth = canvas.width;
  const previousHeight = canvas.height;
  const savedArtwork = document.createElement("canvas");
  savedArtwork.width = previousWidth;
  savedArtwork.height = previousHeight;
  savedArtwork.getContext("2d").drawImage(canvas, 0, 0);

  canvas.width = nextWidth;
  canvas.height = nextHeight;
  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, nextWidth, nextHeight);
  context.drawImage(
    savedArtwork,
    0,
    0,
    previousWidth,
    previousHeight,
    0,
    0,
    nextWidth,
    nextHeight,
  );

  eraserCursor.hidden = true;
  fitCanvasPreview();
  updateCanvasSizeLabels();
  canvasSizeStatus.textContent = `Resized to ${nextWidth} × ${nextHeight} px; existing artwork was scaled to fit.`;
}

function startEditor(instance) {
  wasm = instance.exports;
  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, canvas.width, canvas.height);
  wasm.set_tool(0);
  wasm.set_eraser_shape(0);
  wasm.set_brush_size(Number(sizeInput.value));
  applyBrushColor(customColorInput.value);
  setPanel("brush");
  fitCanvasPreview();
  updateCanvasSizeLabels();

  document
    .getElementById("brush-tool")
    .addEventListener("click", () => chooseTool("brush"));
  document
    .getElementById("eraser-tool")
    .addEventListener("click", () => chooseTool("eraser"));
  canvasTabButton.addEventListener("click", () => {
    setPanel("canvas");
    eraserCursor.hidden = true;
  });
  document
    .getElementById("shape-round")
    .addEventListener("click", () => chooseShape("round"));
  document
    .getElementById("shape-square")
    .addEventListener("click", () => chooseShape("square"));

  const applySelectedColor = () => applyBrushColor(customColorInput.value);
  customColorInput.addEventListener("input", applySelectedColor);
  customColorInput.addEventListener("change", applySelectedColor);
  canvasUnitInput.addEventListener("change", changeCanvasUnit);
  canvasPpiInput.addEventListener("input", updateCanvasSizeLabels);
  document
    .getElementById("apply-canvas-size")
    .addEventListener("click", applyCanvasSize);
  window.addEventListener("resize", fitCanvasPreview);

  sizeInput.addEventListener("input", () => {
    const size = Number(sizeInput.value);
    wasm.set_brush_size(size);
    sizeOutput.value = `${size} px`;
    sizeOutput.textContent = `${size} px`;
    if (activeTool === "eraser" && !eraserCursor.hidden) {
      eraserCursor.style.width = `${size * (canvas.clientWidth / canvas.width)}px`;
      eraserCursor.style.height = `${size * (canvas.clientWidth / canvas.width)}px`;
    }
  });

  canvas.addEventListener("pointerenter", updateEraserCursor);
  canvas.addEventListener("pointerleave", () => {
    eraserCursor.hidden = true;
  });
  canvas.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    updateEraserCursor(event);
    drawing = true;
    canvas.setPointerCapture(event.pointerId);
    const point = pointOnCanvas(event);
    wasm.begin_stroke(point.x, point.y);
  });
  canvas.addEventListener("pointermove", (event) => {
    updateEraserCursor(event);
    if (!drawing) return;
    const point = pointOnCanvas(event);
    wasm.continue_stroke(point.x, point.y);
  });
  const stopDrawing = () => {
    drawing = false;
  };
  canvas.addEventListener("pointerup", stopDrawing);
  canvas.addEventListener("pointercancel", stopDrawing);
  canvas.addEventListener("lostpointercapture", stopDrawing);

  document.getElementById("save-jpg").addEventListener("click", () => {
    try {
      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/jpeg");
      link.download = "social-template.jpg";
      link.click();
      status.textContent = "JPG download started.";
    } catch {
      status.textContent = "Could not create a JPG in this browser.";
    }
  });
}

async function loadEditor() {
  const response = await fetch("./pkg/social_canvas.wasm");
  if (!response.ok)
    throw new Error("The WebAssembly file has not been built yet.");
  const imports = {
    env: {
      canvas_dot: canvasDot,
      canvas_segment: canvasSegment,
    },
  };
  const { instance } = await WebAssembly.instantiate(
    await response.arrayBuffer(),
    imports,
  );
  startEditor(instance);
}

loadEditor().catch(() => {
  status.textContent = "Build the WebAssembly file, then reload the page.";
});
