$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "Полоса — запуск контейнеров" -ForegroundColor Green

Write-Host "Проверка портов 3000 / 8080…"
foreach ($port in 3000, 8080) {
  $conn = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    Where-Object { $_.OwningProcess -ne 0 } | Select-Object -First 1
  if ($conn) {
    $proc = Get-CimInstance Win32_Process -Filter ("ProcessId=" + $conn.OwningProcess) -ErrorAction SilentlyContinue
    $isDocker = $false
    if ($proc -and $proc.Name -match "docker|vpnkit|wslrelay|wslservice|wslhost|com.docker") { $isDocker = $true }
    if (-not $isDocker) {
      $who = if ($proc) { $proc.Name + " (PID " + $proc.ProcessId + ")" } else { [string]$conn.OwningProcess }
      Write-Host ("[!] Порт " + $port + " уже занят процессом: " + $who) -ForegroundColor Yellow
      if ($proc) { Write-Host ("    " + $proc.CommandLine) }
      Write-Host "    Остановите этот процесс или поменяйте порт в docker-compose.yml, иначе по этому адресу откроется чужая страница."
    }
  }
}
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Host "Docker не найден. Установите Docker Desktop:" -ForegroundColor Red
  Write-Host "  winget install -e --id Docker.DockerDesktop"
  exit 1
}

docker compose up --build -d
if ($LASTEXITCODE -ne 0) { Write-Host "docker compose завершился с ошибкой" -ForegroundColor Red; exit 1 }

function Wait-Url($url, $name, $tries) {
  for ($i = 0; $i -lt $tries; $i++) {
    try {
      $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 $url
      if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 400) { Write-Host ("[ok] " + $name) -ForegroundColor Green; return $true }
    } catch {}
    Start-Sleep -Seconds 2
  }
  Write-Host ("[!] " + $name + " не ответил вовремя") -ForegroundColor Yellow
  return $false
}

Write-Host "Ожидание готовности сервисов…"
Wait-Url "http://127.0.0.1:8080/healthz" "Go API (:8080)" 60 | Out-Null
Wait-Url "http://127.0.0.1:8090/health" "Движок (:8090)" 30 | Out-Null
Wait-Url "http://127.0.0.1:3000/" "Сайт (:3000)" 60 | Out-Null

# Determine the PC LAN address for the phone.
$lanIp = $null
try {
  $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" -and $_.PrefixOrigin -ne "WellKnown" } |
    Sort-Object -Property InterfaceMetric | Select-Object -First 1
  if ($ips) { $lanIp = $ips.IPAddress }
} catch {}
if (-not $lanIp) {
  try {
    $lanIp = (Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | Select-Object -First 1).IPv4Address.IPAddress
  } catch {}
}

Write-Host ""
Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host " Сайт:  http://localhost:3000" -ForegroundColor White
if ($lanIp) {
  Write-Host (" Адрес для телефона (в приложении «Профиль»):  http://" + $lanIp + ":8080") -ForegroundColor White
} else {
  Write-Host " Адрес для телефона: узнайте IPv4 вашего ПК (ipconfig) и укажите http://IP:8080" -ForegroundColor White
}
Write-Host " Движок доступен только с ПК:  http://127.0.0.1:8090" -ForegroundColor DarkGray
Write-Host " Логи:  docker compose logs -f api engine" -ForegroundColor DarkGray
Write-Host "==================================================================" -ForegroundColor Cyan

