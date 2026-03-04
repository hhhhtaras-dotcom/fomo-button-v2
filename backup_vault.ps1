# FOMO BUTTON 2.0 — Backup Vault
$timestamp = Get-Date -Format "yyyyMMdd_HHmm"
$backupDir = "backups"
$backupName = "fomo_v2_backup_$timestamp.zip"

if (!(Test-Path $backupDir)) {
    New-Item -ItemType Directory -Path $backupDir
}

Write-Host "📦 Creating backup: $backupName ..." -ForegroundColor Cyan

$excludeList = @("node_modules", ".git", ".gemini", "backups")
Compress-Archive -Path "public", "server.js", "package.json", "version.json" -DestinationPath "$backupDir\$backupName"

Write-Host "✅ Backup saved to $backupDir" -ForegroundColor Green
Write-Host "To rollback: extract the contents of the zip file back to the root directory." -ForegroundColor Yellow
