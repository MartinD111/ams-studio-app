# AMS Studio Windows Development Environment
# Source this before running cargo commands:
#   . .\scripts\win-dev-env.ps1

$env:CARGO_TARGET_DIR = "C:\ams-build-target"
$env:FFMPEG_DIR = "C:\ams-dev-deps\ffmpeg\ffmpeg-n8.1.3-9-g29e619e767-win64-lgpl-shared-8.1"
$env:LIBCLANG_PATH = "C:\ams-dev-deps\llvm\bin"
$env:ORT_LIB_LOCATION = "C:\ams-dev-deps\onnxruntime-win-x64-1.28.0\lib"
$env:ORT_PREFER_DYNAMIC_LINK = "1"
$env:GGML_NATIVE = "OFF"
$env:CMAKE_GENERATOR = "Ninja"

$addPaths = @(
    "$env:USERPROFILE\.cargo\bin",
    "$env:LOCALAPPDATA\Android\Sdk\cmake\3.22.1\bin",
    "C:\ams-dev-deps\llvm\bin",
    "$env:FFMPEG_DIR\bin",
    "$env:ORT_LIB_LOCATION"
)
foreach ($p in $addPaths) {
    if ((Test-Path $p) -and -not ($env:PATH -split ';' -contains $p)) {
        $env:PATH = "$p;$env:PATH"
    }
}
Write-Host "AMS Studio Win dev env ready."
Write-Host "  CARGO_TARGET_DIR = $env:CARGO_TARGET_DIR"
Write-Host "  FFMPEG_DIR       = $env:FFMPEG_DIR"
Write-Host "  LIBCLANG_PATH    = $env:LIBCLANG_PATH"
Write-Host "  ORT_LIB_LOCATION = $env:ORT_LIB_LOCATION"
