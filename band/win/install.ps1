# Ставит приложение «P2P» на браслет Xiaomi через обычную Mi Fitness
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$pkg = 'ua.p2p.band'
function Stop-Me($t) { Write-Host "`n[X] $t" -ForegroundColor Red; exit 1 }
function Step($t) { Write-Host "`n>> $t" -ForegroundColor Cyan }

foreach ($f in 'launch.dex', 'p2p-band.rpk') { if (-not (Test-Path (Join-Path $here $f))) { Stop-Me "Нет файла $f. Сначала распакуй архив целиком, потом запускай." } }

$adb = @((Join-Path $here 'platform-tools\adb.exe'), 'C:\platform-tools\adb.exe') | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $adb) { $c = Get-Command adb -ErrorAction SilentlyContinue; if ($c) { $adb = $c.Source } }
if (-not $adb) {
  Step 'Скачиваю ADB с сайта Google'
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip' -OutFile (Join-Path $here 'pt.zip') -UseBasicParsing
    Expand-Archive (Join-Path $here 'pt.zip') $here -Force
  } catch { Stop-Me "Не скачалось: $_" }
  $adb = Join-Path $here 'platform-tools\adb.exe'
}

Step 'Ищу телефон (кабель USB, экран разблокирован)'
$serial = $null
for ($i = 0; $i -lt 60 -and -not $serial; $i++) {
  $l = & $adb devices 2>$null
  # телевизор по Wi-Fi тоже бывает в списке: берём то, где стоит Mi Fitness
  foreach ($x in $l) { if ($x -match '^(\S+)\s+device$') { $s = $Matches[1]; if ((& $adb -s $s shell pm path com.xiaomi.wearable 2>$null) -match 'package:') { $serial = $s; break } } }
  if (-not $serial) { if ($l -match 'unauthorized') { Write-Host '   На телефоне нажми «Разрешить отладку по USB»' -ForegroundColor Yellow } elseif ($i % 5 -eq 0) { Write-Host '   Жду телефон с Mi Fitness...' }; Start-Sleep 2 }
}
if (-not $serial) { Stop-Me 'Телефон не найден. Проверь кабель и «Отладку по USB».' }
Write-Host "   Нашёл: $serial" -ForegroundColor Green
$paths = & $adb -s $serial shell pm path com.xiaomi.wearable | ForEach-Object { ($_ -replace 'package:', '').Trim() } | Where-Object { $_ }
$apk = $paths | Where-Object { $_ -match 'base\.apk$' } | Select-Object -First 1
if (-not $apk) { $apk = $paths | Select-Object -First 1 }

Step 'Копирую файл в «Загрузки» телефона'
& $adb -s $serial push (Join-Path $here 'p2p-band.rpk') /sdcard/Download/p2p-band.rpk
if ($LASTEXITCODE -ne 0) { Stop-Me 'Файл не скопировался.' }
& $adb -s $serial push (Join-Path $here 'launch.dex') /data/local/tmp/launch.dex
if ($LASTEXITCODE -ne 0) { Stop-Me 'Файл не скопировался.' }

Step 'Открываю скрытое меню Mi Fitness'
& $adb -s $serial shell monkey -p com.xiaomi.wearable -c android.intent.category.LAUNCHER 1 2>$null | Out-Null
Start-Sleep 5
$r = (& $adb -s $serial shell "CLASSPATH=/data/local/tmp/launch.dex app_process / LaunchFragment $apk" 2>&1 | Out-String).Trim()
& $adb -s $serial shell rm -f /data/local/tmp/launch.dex
if ($r -notmatch 'SUCCESS') { Write-Host $r; Stop-Me 'Меню не открылось. Пришли Claude снимок этого окна.' }

Write-Host "`n   На телефоне открылось меню с четырьмя кнопками." -ForegroundColor Green
Write-Host '   1. Нажми «click to input package name» и коснись поля ввода.'
Read-Host '   2. Потом нажми Enter здесь - имя впишется само'
& $adb -s $serial shell input text $pkg
Write-Host "   3. Проверь, что в поле ровно  $pkg  и нажми OK."
Write-Host '   4. Нажми «install third app» и выбери p2p-band.rpk в «Загрузках».'
Write-Host "`n   Браслет держи рядом. Через минуту «P2P» появится в списке приложений браслета." -ForegroundColor Green
