$ErrorActionPreference = 'Stop'

$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$workspaceToolchainRoot = [System.IO.Path]::GetFullPath((Join-Path $projectDir '..\work'))
$localCargoHome = Join-Path $workspaceToolchainRoot '.cargo'
$localRustupHome = Join-Path $workspaceToolchainRoot '.rustup'
$localCargo = Join-Path $localCargoHome 'bin\cargo.exe'

if (Test-Path -LiteralPath $localCargo) {
    $env:CARGO_HOME = $localCargoHome
    $env:RUSTUP_HOME = $localRustupHome
    $cargoPath = $localCargo
} else {
    $cargoCommand = Get-Command cargo -ErrorAction SilentlyContinue
    if (-not $cargoCommand) {
        throw 'Cargo is not installed. Install Rust and the wasm32-unknown-unknown target, then try again.'
    }
    $cargoPath = $cargoCommand.Source
}

Push-Location $projectDir
try {
    & $cargoPath build --offline --target wasm32-unknown-unknown --release
    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }

    $packageDir = Join-Path $projectDir 'pkg'
    New-Item -ItemType Directory -Path $packageDir -Force | Out-Null
    $wasmSource = Join-Path $projectDir 'target\wasm32-unknown-unknown\release\social_canvas.wasm'
    $wasmTarget = Join-Path $packageDir 'social_canvas.wasm'
    Copy-Item -LiteralPath $wasmSource -Destination $wasmTarget -Force
    Write-Host "Built $wasmTarget"
} finally {
    Pop-Location
}
