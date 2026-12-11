<#
  OPTIONAL fallback: manual worktrees, one per lane, if you prefer separate Claude sessions.
  Subagents already use `isolation: worktree`; you do not need this for the normal flow.
  Usage: powershell -ExecutionPolicy Bypass -File .\scripts\setup-worktrees.ps1 -Repo "C:\Users\impro\Dev\TraceViz"
#>
param([string]$Repo = "C:\Users\impro\Dev\TraceViz")
$ErrorActionPreference = "Stop"
Push-Location $Repo
try {
  $base = (git rev-parse --abbrev-ref HEAD).Trim()
  if ($base -eq "main" -or $base -eq "master") { throw "Switch to feat/fork-and-break first." }
  $root = Join-Path (Split-Path -Parent $Repo) "TraceViz-wt"
  New-Item -ItemType Directory -Force -Path $root | Out-Null
  foreach ($lane in @("vta","lang","fork","learn","render","app","tests")) {
    $path = Join-Path $root $lane
    if (-not (Test-Path $path)) { git worktree add -b "wt/$lane" $path $base | Out-Null; Write-Host "created $path" }
  }
  Write-Host "Done. Run npm install inside each worktree if needed. Merge in order: vta, lang, tests, render, learn, fork, app."
} finally { Pop-Location }
