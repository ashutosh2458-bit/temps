# Canvas

A small social graphics editor built with Rust and WebAssembly.

## Features

- White square drawing workspace at 1080 × 1080 pixels
- Canvas tab with width and height controls in pixels, inches, centimeters, or millimeters
- Adjustable PPI for physical canvas units, with existing artwork scaled when dimensions change
- Brush with adjustable size and a color palette
- Native custom color picker for choosing any brush color
- Eraser with round and square shapes
- 2 px eraser outline preview that follows the selected size and shape
- JPG download through the browser
- Main interface color: `#B4D7CD`

The JPG is generated in the browser and downloaded to the computer. The browser controls the download location.

## Run locally

Install Rust and the `wasm32-unknown-unknown` target. Add the target with `rustup target add wasm32-unknown-unknown` if it is missing.

From this folder, build the WebAssembly module and start a local static server:

```powershell
.\build.ps1
python -m http.server 8000
```

Open `http://localhost:8000` in a browser. The app has no Rust crate dependencies.

## Publish with GitHub Pages

The workflow in `.github/workflows/deploy-pages.yml` builds the WebAssembly module and deploys the static site whenever you push to `main` or `master`. It can also be started from the repository's Actions tab.

1. Create an empty repository on GitHub.
2. Put the **contents of this folder** at the repository root, including the `.github` folder.
3. Push the files to the repository's `main` or `master` branch.
4. In the repository, open **Settings → Pages** and select **GitHub Actions** as the publishing source.
5. Open **Actions** and wait for **Deploy to GitHub Pages** to finish. GitHub shows the site URL under **Settings → Pages**.

