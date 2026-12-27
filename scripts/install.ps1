$ErrorActionPreference = 'Stop'
node "$PSScriptRoot/profile.mjs" install @args
if ($LASTEXITCODE) { throw 'Installation failed' }
