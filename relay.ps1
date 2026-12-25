# Посредник для Bybit P2P API на домашнем ноуте (Windows).
# Запросы к Bybit уходят с домашнего IP. Ключей Bybit здесь нет: их подписывает сервер в Cloudflare.
# Запуск: PowerShell от имени администратора:
#   irm https://raw.githubusercontent.com/roza54468542-lgtm/limity/main/relay.ps1 | iex
$ErrorActionPreference = 'Stop'
$dir = 'C:\relay'
New-Item -ItemType Directory -Force -Path $dir | Out-Null

Write-Host '== 1/4 Скачиваю Caddy (маленький веб-сервер) ==' -ForegroundColor Cyan
$exe = Join-Path $dir 'caddy.exe'
if (-not (Test-Path $exe)) {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest -UseBasicParsing 'https://caddyserver.com/api/download?os=windows&arch=amd64' -OutFile $exe
}

Write-Host '== 2/4 Настраиваю пересылку на api.bybit.com ==' -ForegroundColor Cyan
$tokFile = Join-Path $dir 'token.txt'
if (-not (Test-Path $tokFile)) { ([guid]::NewGuid().ToString('N')) | Set-Content -NoNewline $tokFile }
$TOKEN = (Get-Content $tokFile -Raw).Trim()
@"
{
	admin off
}
http://127.0.0.1:8787 {
	@ok header X-Relay-Token $TOKEN
	handle @ok {
		reverse_proxy https://api.bybit.com {
			header_up Host api.bybit.com
			header_up -X-Relay-Token
		}
	}
	respond "no" 403
}
"@ | Set-Content -Encoding ASCII (Join-Path $dir 'Caddyfile')

Write-Host '== 3/4 Автозапуск при включении ноута ==' -ForegroundColor Cyan
Get-Process caddy -ErrorAction SilentlyContinue | Stop-Process -Force
$act = New-ScheduledTaskAction -Execute $exe -Argument "run --config `"$dir\Caddyfile`"" -WorkingDirectory $dir
$trg = New-ScheduledTaskTrigger -AtStartup
$set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit 0 -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'BybitRelay' -Action $act -Trigger $trg -Settings $set -User 'SYSTEM' -RunLevel Highest -Force | Out-Null
Start-ScheduledTask -TaskName 'BybitRelay'
Start-Sleep 3

# ноут не засыпает от сети и при закрытой крышке (от батареи — как было)
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
powercfg /setactive SCHEME_CURRENT

Write-Host '== 4/4 Открываю доступ через Tailscale Funnel ==' -ForegroundColor Cyan
$ts = 'C:\Program Files\Tailscale\tailscale.exe'
$url = ''
if (Test-Path $ts) {
  & $ts funnel --bg 8787
  $st = (& $ts funnel status) -join "`n"
  if ($st -match '(https://[^\s]+\.ts\.net)') { $url = $Matches[1] }
} else {
  Write-Host 'Tailscale не установлен: поставь с tailscale.com/download, войди и запусти этот скрипт ещё раз.' -ForegroundColor Yellow
}

$ip = try { (Invoke-RestMethod -UseBasicParsing 'https://api.ipify.org') } catch { '?' }
Write-Host ''
Write-Host '===================== ГОТОВО =====================' -ForegroundColor Green
Write-Host "IP для ключа Bybit:  $ip"
Write-Host "BYBIT_RELAY:         $url"
Write-Host "BYBIT_RELAY_TOKEN:   $TOKEN"
Write-Host '=================================================='
if (-not $url) { Write-Host 'BYBIT_RELAY пустой — сначала Tailscale (см. выше), потом запусти скрипт ещё раз.' -ForegroundColor Yellow }
