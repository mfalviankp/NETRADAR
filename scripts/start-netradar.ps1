[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $repo 'backend'
$python = Join-Path $backend '.venv/Scripts/python.exe'

if (!(Test-Path -LiteralPath $python -PathType Leaf)) {
    throw 'Install the backend dependencies using the steps in README.md.'
}

Push-Location -LiteralPath $backend
try {
    & $python -m app.local
    if ($LASTEXITCODE -ne 0) { throw "NETRADAR exited with code $LASTEXITCODE." }
} finally {
    Pop-Location
}
