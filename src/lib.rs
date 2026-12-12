//! Small drawing-state core compiled to WebAssembly.
//!
//! Browser input and canvas APIs stay in `loader.js`. This module owns the
//! selected tool, brush settings, eraser shape, and stroke coordinates.

static mut ACTIVE_TOOL: u32 = 0;
static mut ERASER_SHAPE: u32 = 0;
static mut BRUSH_SIZE: f64 = 18.0;
static mut COLOR_RED: u32 = 32;
static mut COLOR_GREEN: u32 = 49;
static mut COLOR_BLUE: u32 = 45;
static mut LAST_X: f64 = 0.0;
static mut LAST_Y: f64 = 0.0;

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn canvas_dot(
        x: f64,
        y: f64,
        size: f64,
        red: u32,
        green: u32,
        blue: u32,
        erasing: u32,
        shape: u32,
    );
    fn canvas_segment(
        start_x: f64,
        start_y: f64,
        end_x: f64,
        end_y: f64,
        size: f64,
        red: u32,
        green: u32,
        blue: u32,
        erasing: u32,
        shape: u32,
    );
}

#[no_mangle]
pub extern "C" fn set_tool(tool: u32) {
    unsafe { ACTIVE_TOOL = tool.min(1) };
}

#[no_mangle]
pub extern "C" fn set_eraser_shape(shape: u32) {
    unsafe { ERASER_SHAPE = shape.min(1) };
}

#[no_mangle]
pub extern "C" fn set_brush_size(size: f64) {
    let safe_size = if size.is_finite() {
        size.clamp(1.0, 500.0)
    } else {
        18.0
    };
    unsafe { BRUSH_SIZE = safe_size };
}

#[no_mangle]
pub extern "C" fn set_brush_color(red: u32, green: u32, blue: u32) {
    unsafe {
        COLOR_RED = red.min(255);
        COLOR_GREEN = green.min(255);
        COLOR_BLUE = blue.min(255);
    }
}

#[no_mangle]
pub extern "C" fn begin_stroke(x: f64, y: f64) {
    unsafe {
        LAST_X = x;
        LAST_Y = y;
        let erasing = ACTIVE_TOOL;
        let (red, green, blue) = if erasing == 1 {
            (255, 255, 255)
        } else {
            (COLOR_RED, COLOR_GREEN, COLOR_BLUE)
        };
        canvas_dot(x, y, BRUSH_SIZE, red, green, blue, erasing, ERASER_SHAPE);
    }
}

#[no_mangle]
pub extern "C" fn continue_stroke(x: f64, y: f64) {
    unsafe {
        let erasing = ACTIVE_TOOL;
        let (red, green, blue) = if erasing == 1 {
            (255, 255, 255)
        } else {
            (COLOR_RED, COLOR_GREEN, COLOR_BLUE)
        };
        canvas_segment(
            LAST_X,
            LAST_Y,
            x,
            y,
            BRUSH_SIZE,
            red,
            green,
            blue,
            erasing,
            ERASER_SHAPE,
        );
        LAST_X = x;
        LAST_Y = y;
    }
}
