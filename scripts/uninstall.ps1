$ErrorActionPreference = 'Stop'
node "$PSScriptRoot/profile.mjs" uninstall @args
if ($LASTEXITCODE) { throw 'Uninstall failed' }
