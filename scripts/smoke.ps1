param(
  [string]$Api = "http://127.0.0.1:8080",
  [string]$Engine = "http://127.0.0.1:8090"
)

$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Call($method, $url, $bodyObj, $token) {
  $headers = @{}
  if ($token) { $headers["Authorization"] = "Bearer $token" }
  $bodyBytes = $null
  if ($null -ne $bodyObj) {
    $json = $bodyObj | ConvertTo-Json -Depth 8 -Compress
    $bodyBytes = [Text.Encoding]::UTF8.GetBytes($json)
    $headers["Content-Type"] = "application/json; charset=utf-8"
  }
  try {
    $r = Invoke-WebRequest -UseBasicParsing -Method $method -Uri $url -Headers $headers -Body $bodyBytes
    return @{ Status = [int]$r.StatusCode; Body = $r.Content }
  } catch {
    $resp = $_.Exception.Response
    if ($resp -eq $null) { return @{ Status = 0; Body = $_.Exception.Message } }
    $code = [int]$resp.StatusCode
    $stream = $resp.GetResponseStream()
    $reader = New-Object IO.StreamReader($stream, [Text.Encoding]::UTF8)
    return @{ Status = $code; Body = $reader.ReadToEnd() }
  }
}

function Show($label, $method, $url, $res) {
  Write-Host ""
  Write-Host ("=== " + $label + " ===") -ForegroundColor Cyan
  Write-Host ("-> " + $method + " " + $url)
  Write-Host ("<- HTTP " + $res.Status)
  $b = $res.Body
  if ($b -eq $null) { $b = "" }
  if ($b.Length -gt 700) { $b = $b.Substring(0, 700) + " …" }
  Write-Host $b
}

$stamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$email = "smoke_" + $stamp + "@example.com"

Write-Host "Полоса — smoke-тест API и движка" -ForegroundColor Green
Write-Host ("API:    " + $Api)
Write-Host ("Engine: " + $Engine)

# --- Go API ---
$r = Call GET "$Api/api/v1/articles?topic=tech" $null $null
Show "Лента (тема tech)" GET "$Api/api/v1/articles?topic=tech" $r

$r = Call GET "$Api/api/v1/articles/1" $null $null
Show "Одна статья" GET "$Api/api/v1/articles/1" $r

$r = Call GET "$Api/api/v1/search?q=%D0%B7%D0%B0%D1%80%D0%B0%D0%B6%D0%B5%D0%BD%D0%B8%D0%B5" $null $null
Show "Поиск (заражение)" GET "$Api/api/v1/search?q=..." $r

$r = Call GET "$Api/api/v1/trending" $null $null
Show "В тренде" GET "$Api/api/v1/trending" $r

$reg = @{ name = "Смоук Тест"; email = $email; password = "password123" }
$r = Call POST "$Api/api/v1/auth/register" $reg $null
Show "Регистрация (успех) -> 201" POST "$Api/api/v1/auth/register" $r
$token = $null
if ($r.Status -eq 201) {
  try { $token = ($r.Body | ConvertFrom-Json).token } catch {}
}

$r = Call POST "$Api/api/v1/auth/register" $reg $null
Show "Повторная регистрация -> 409" POST "$Api/api/v1/auth/register" $r

$bad = @{ name = "X"; email = "not-an-email"; password = "123" }
$r = Call POST "$Api/api/v1/auth/register" $bad $null
Show "Плохая форма -> 422" POST "$Api/api/v1/auth/register" $r

$r = Call GET "$Api/api/v1/me" $null $null
Show "Без сессии -> 401" GET "$Api/api/v1/me" $r

$r = Call GET "$Api/api/v1/articles/999999" $null $null
Show "Неизвестная статья -> 404" GET "$Api/api/v1/articles/999999" $r

if ($token) {
  $r = Call GET "$Api/api/v1/me" $null $token
  Show "Профиль с токеном" GET "$Api/api/v1/me" $r
  $r = Call PUT "$Api/api/v1/articles/1/like" $null $token
  Show "Лайк" PUT "$Api/api/v1/articles/1/like" $r
  $r = Call PUT "$Api/api/v1/articles/1/bookmark" $null $token
  Show "Закладка" PUT "$Api/api/v1/articles/1/bookmark" $r
  $r = Call POST "$Api/api/v1/articles/1/comments" @{ text = "Тестовый комментарий" } $token
  Show "Комментарий" POST "$Api/api/v1/articles/1/comments" $r
}

$r = Call GET "$Api/api/v1/status" $null $null
Show "Состояние системы" GET "$Api/api/v1/status" $r

# --- C++ engine ---
$r = Call GET "$Engine/health" $null $null
Show "Движок: health" GET "$Engine/health" $r

$r = Call GET "$Engine/v1/search?q=%D0%B7%D0%B0%D1%80%D0%B0%D0%B6%D0%B5%D0%BD%D0%B8%D0%B5" $null $null
Show "Движок: поиск" GET "$Engine/v1/search?q=..." $r

$r = Call GET "$Engine/v1/trending?limit=3" $null $null
Show "Движок: тренды" GET "$Engine/v1/trending" $r

Write-Host ""
Write-Host "Готово." -ForegroundColor Green

