# EKODI 토스증권 조회 전용 중계기 - 집·교회 Windows PC 설치 (INVEST-TOSS-RELAY-002)
# 실행: PowerShell(관리자)에서
#   irm https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/main/tools/toss-readonly-relay/windows/install-toss-relay.ps1 | iex
# - 공유기 포트 개방·터널 없음: PC가 토스에서 '조회'만 한 뒤 서명해서 ekodi.kr 로 올려 보냅니다.
# - 주문 기능 없음. 토스 키는 이 PC의 보호된 파일에만 저장됩니다(채팅·브라우저 입력 금지).
# - 창이 뜨지 않는 예약 작업으로 평일 08~20시, 30분마다 실행됩니다.
$ErrorActionPreference = 'Stop'
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { Write-Host '관리자 권한 PowerShell에서 실행해 주세요.' -ForegroundColor Yellow; return }

$Dir = Join-Path $env:ProgramData 'EKODI\toss-relay'
$Raw = 'https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/main/tools/toss-readonly-relay/relay.mjs'
New-Item -ItemType Directory -Force -Path $Dir | Out-Null

# 1) Node.js 20 이상
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
$ok = $false
if ($node) { try { $ok = [int]((& $node -p "process.versions.node.split('.')[0]")) -ge 20 } catch {} }
if (-not $ok) {
  Write-Host 'Node.js LTS 설치 중...'
  winget install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements | Out-Null
  $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
  $node = (Get-Command node -ErrorAction Stop).Source
}

# 2) 중계기 파일
Invoke-WebRequest -UseBasicParsing -Uri $Raw -OutFile (Join-Path $Dir 'relay.mjs')

# 3) 설정 파일(권한: 관리자·SYSTEM만)
$EnvFile = Join-Path $Dir 'relay.env'
$existing = @{}
if (Test-Path $EnvFile) { Get-Content $EnvFile | ForEach-Object { if ($_ -match '^([A-Z_]+)=(.*)$') { $existing[$Matches[1]] = $Matches[2] } } }
function Read-Secret([string]$Prompt) {
  $s = Read-Host -AsSecureString $Prompt
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}
$cid = $existing['TOSS_CLIENT_ID']; $csec = $existing['TOSS_CLIENT_SECRET']; $shared = $existing['TOSS_RELAY_SHARED_SECRET']
if (-not $cid) { $cid = Read-Secret '토스증권 Open API client_id 를 붙여넣고 Enter (화면에 표시되지 않음)' }
if (-not $csec) { $csec = Read-Secret '토스증권 Open API client_secret 을 붙여넣고 Enter (화면에 표시되지 않음)' }
if (-not $shared) { $bytes = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes); $shared = -join ($bytes | ForEach-Object { $_.ToString('x2') }) }
@(
  "TOSS_CLIENT_ID=$cid",
  "TOSS_CLIENT_SECRET=$csec",
  "TOSS_RELAY_SHARED_SECRET=$shared",
  'TOSS_PUSH_INTERVAL_MIN=30'
) | Set-Content -Path $EnvFile -Encoding ascii
icacls $EnvFile /inheritance:r /grant:r '*S-1-5-32-544:(R,W)' '*S-1-5-18:(R)' | Out-Null

# 4) 창 없는 예약 작업(로그온 여부와 무관, SYSTEM으로 실행)
$TaskName = 'EKODI Toss Readonly Relay'
$action = New-ScheduledTaskAction -Execute $node -Argument "--env-file=`"$EnvFile`" `"$(Join-Path $Dir 'relay.mjs')`" --push" -WorkingDirectory $Dir
$triggers = @((New-ScheduledTaskTrigger -AtStartup))
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -Hidden
$taskPrincipal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Limited
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $triggers -Settings $settings -Principal $taskPrincipal -Force | Out-Null

# 5) 1회 시험 전송(토스 허용 IP 등록 전이면 TOSS_IP_NOT_ALLOWED 가 정상)
$ip = (Invoke-RestMethod -UseBasicParsing 'https://api.ipify.org')
Write-Host ''
Write-Host '== 1회 시험 ==' -ForegroundColor Cyan
& $node "--env-file=$EnvFile" (Join-Path $Dir 'relay.mjs') --once
Start-ScheduledTask -TaskName $TaskName

Set-Clipboard -Value $shared
Write-Host ''
Write-Host '== 설치 완료 ==' -ForegroundColor Green
Write-Host "1) 토스증권 PC웹 > 설정 > Open API > 허용 IP 에 등록할 이 PC의 공인 IP:  $ip"
Write-Host '2) Cloudflare EKODI Production > ekodi-auth-api > 설정 > 변수 및 비밀 에 비밀 2개 등록:'
Write-Host '     TOSS_RELAY_SHARED_SECRET = (방금 클립보드에 복사됨, 그대로 붙여넣기)'
Write-Host '     INVEST_TOSS_READONLY_ENABLED = true'
Write-Host '3) 확인: https://ekodi.kr/api/control/invest/toss-relay/health'
Write-Host '끄기: 작업 스케줄러에서 "EKODI Toss Readonly Relay" 사용 안 함, 또는 토스 PC웹에서 키 폐기'
