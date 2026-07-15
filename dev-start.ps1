# Lumiiring Automatic Dev Launcher (PowerShell)
# Automatically detects LAN IPv4, updates .env, and launches Backend + Expo.
Write-Host "Starting Lumiiring Automatic Dev Launcher..." -ForegroundColor Cyan
node "$PSScriptRoot\scripts\dev-start.js"
