const canvas = document.getElementById("drawing-canvas");
const canvasWrap = canvas.parentElement;
const eraserCursor = document.getElementById("eraser-cursor");
const context = canvas.getContext("2d", { alpha: false });
const status = document.getElementById("download-status");
const sizeInput = document.getElementById("brush-size");
const sizeOutput = document.getElementById("brush-size-value");
const customColorInput = document.getElementById("custom-color");
const colorButtons = [
  ["color-ink", "#20312D", "Ink"],
  ["color-mint", "#7EA99B", "Sage"],
  ["color-coral", "#E7785B", "Coral"],
  ["color-gold", "#E7B65D", "Gold"],
  ["color-rose", "#CF9AA2", "Rose"],
  ["color-lavender", "#A39BCB", "Lavender"],
];

let wasm;
let drawing = false;
let activeTool = "brush";
let activeEraserShape = "round";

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

function chooseTool(tool) {
  const brushButton = document.getElementById("brush-tool");
  const eraserButton = document.getElementById("eraser-tool");
  const shapePanel = document.getElementById("eraser-shape-panel");
  const panelTitle = document.getElementById("tool-panel-title");

  setPressed(brushButton, tool === "brush", "tool-button");
  setPressed(eraserButton, tool === "eraser", "tool-button");
  activeTool = tool;
  canvasWrap.classList.toggle("eraser-active", tool === "eraser");
  eraserCursor.hidden = true;
  panelTitle.textContent = tool === "brush" ? "Brush" : "Eraser";
  shapePanel.hidden = tool !== "eraser";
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

function chooseColor(buttonId, hex, name) {
  const [red, green, blue] = rgbFromHex(hex);
  wasm.set_brush_color(red, green, blue);
  customColorInput.value = hex;
  for (const [id] of colorButtons) {
    const button = document.getElementById(id);
    setPressed(button, id === buttonId, "color-swatch");
  }
  document
    .getElementById("current-color-dot")
    .style.setProperty("--current-color", hex);
  document.getElementById("current-color-value").textContent = name;
}

function chooseCustomColor(hex) {
  const normalizedHex = hex.toUpperCase();
  const [red, green, blue] = rgbFromHex(normalizedHex);
  wasm.set_brush_color(red, green, blue);
  for (const [id] of colorButtons) {
    setPressed(document.getElementById(id), false, "color-swatch");
  }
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

function startEditor(instance) {
  wasm = instance.exports;
  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, canvas.width, canvas.height);
  wasm.set_tool(0);
  wasm.set_eraser_shape(0);
  wasm.set_brush_size(Number(sizeInput.value));
  chooseColor(...colorButtons[0]);

  document
    .getElementById("brush-tool")
    .addEventListener("click", () => chooseTool("brush"));
  document
    .getElementById("eraser-tool")
    .addEventListener("click", () => chooseTool("eraser"));
  document
    .getElementById("shape-round")
    .addEventListener("click", () => chooseShape("round"));
  document
    .getElementById("shape-square")
    .addEventListener("click", () => chooseShape("square"));

  for (const [id, color, name] of colorButtons) {
    document
      .getElementById(id)
      .addEventListener("click", () => chooseColor(id, color, name));
  }
  customColorInput.addEventListener("input", () =>
    chooseCustomColor(customColorInput.value),
  );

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
