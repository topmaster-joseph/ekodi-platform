# EKODI 토스증권 조회 전용 중계기 - 집·교회 Windows PC 설치 (INVEST-TOSS-RELAY-002)
# 실행: PowerShell(관리자)에서
#   irm https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/main/tools/toss-readonly-relay/windows/install-toss-relay.ps1 | iex
# - 공유기 포트 개방·터널 없음: PC가 토스에서 '조회'만 한 뒤 서명해서 ekodi.kr 로 올려 보냅니다.
# - 주문 기능 없음. 토스 키는 이 PC의 보호된 파일에만 저장됩니다(채팅·브라우저 입력 금지).
# - 창이 뜨지 않는 예약 작업으로 평일 08~20시, 30분마다 실행됩니다.
# - PC 여러 대(예: 집·교회·사무실)에 설치하면, 켜져 있는 한 대만 '당번'으로 일하고 꺼지면 다른 PC가 이어받습니다.
#   첫 PC에서 만든 '설치파일'(비밀번호로 암호화)을 다른 PC에 가져가 같은 명령을 실행하면 됩니다.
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
function Get-BundleKey([string]$Pass, [byte[]]$Salt) {
  $kdf = New-Object Security.Cryptography.Rfc2898DeriveBytes($Pass, $Salt, 200000, [Security.Cryptography.HashAlgorithmName]::SHA256)
  $kdf.GetBytes(32)
}
function Export-Bundle([hashtable]$Values, [string]$Path) {
  do { $pass = Read-Secret '다른 PC 설치용 설치파일 비밀번호(8자 이상)를 정해 입력' } while ($pass.Length -lt 8)
  $salt = New-Object byte[] 16; $rng = [Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($salt)
  $aes = [Security.Cryptography.Aes]::Create(); $aes.Key = Get-BundleKey $pass $salt; $aes.GenerateIV()
  $plain = [Text.Encoding]::UTF8.GetBytes(($Values | ConvertTo-Json -Compress))
  $cipher = $aes.CreateEncryptor().TransformFinalBlock($plain, 0, $plain.Length)
  $mac = (New-Object Security.Cryptography.HMACSHA256(,$aes.Key)).ComputeHash([byte[]]($aes.IV + $cipher))
  @{ v = 1; salt = [Convert]::ToBase64String($salt); iv = [Convert]::ToBase64String($aes.IV); data = [Convert]::ToBase64String($cipher); mac = [Convert]::ToBase64String($mac) } | ConvertTo-Json -Compress | Set-Content -Path $Path -Encoding ascii
}
function Import-Bundle([string]$Path) {
  $b = Get-Content -Raw $Path | ConvertFrom-Json
  $pass = Read-Secret '설치파일 비밀번호 입력'
  $key = Get-BundleKey $pass ([Convert]::FromBase64String($b.salt))
  $iv = [Convert]::FromBase64String($b.iv); $cipher = [Convert]::FromBase64String($b.data)
  $mac = (New-Object Security.Cryptography.HMACSHA256(,$key)).ComputeHash([byte[]]($iv + $cipher))
  if ([Convert]::ToBase64String($mac) -ne $b.mac) { throw '비밀번호가 틀렸거나 설치파일이 손상되었습니다.' }
  $aes = [Security.Cryptography.Aes]::Create(); $aes.Key = $key; $aes.IV = $iv
  $plain = $aes.CreateDecryptor().TransformFinalBlock($cipher, 0, $cipher.Length)
  [Text.Encoding]::UTF8.GetString($plain) | ConvertFrom-Json
}
$cid = $existing['TOSS_CLIENT_ID']; $csec = $existing['TOSS_CLIENT_SECRET']; $shared = $existing['TOSS_RELAY_SHARED_SECRET']
$firstPc = $false
if ($cid -and $csec -and $shared) {
  $again = Read-Host '이미 저장된 토스 키가 있습니다. 키를 다시 입력할까요? (y/N)'
  if ($again -match '^[yY]') {
    $cid = (Read-Secret '토스증권 Open API client_id 를 붙여넣고 Enter (화면에 표시되지 않음)').Trim()
    $csec = (Read-Secret '토스증권 Open API client_secret 을 붙여넣고 Enter (화면에 표시되지 않음)').Trim()
    $firstPc = $true
  }
}
if (-not ($cid -and $csec -and $shared)) {
  $bundlePath = (Read-Host '다른 PC에서 만든 설치파일이 있으면 그 파일을 이 창에 끌어다 놓고 Enter (첫 PC면 그냥 Enter)').Trim('"', ' ')
  if ($bundlePath -and (Test-Path $bundlePath)) {
    $v = Import-Bundle $bundlePath
    $cid = $v.cid; $csec = $v.csec; $shared = $v.shared
  } else {
    $firstPc = $true
    $cid = (Read-Secret '토스증권 Open API client_id 를 붙여넣고 Enter (화면에 표시되지 않음)').Trim()
    $csec = (Read-Secret '토스증권 Open API client_secret 을 붙여넣고 Enter (화면에 표시되지 않음)').Trim()
    $bytes = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes); $shared = -join ($bytes | ForEach-Object { $_.ToString('x2') })
  }
}
# 에코디정책 법령 정보(법제처 Open API, POLICY-LAW-RELAY-001): 인증키(OC)는 이 PC에만 저장합니다.
$lawOc = $existing['LAW_GO_KR_OC']
$ocIn = (Read-Host ("법제처 Open API 인증키(OC)를 입력하고 Enter" + $(if ($lawOc) { " (그대로 두려면 그냥 Enter)" } else { " (없으면 그냥 Enter)" }))).Trim()
if ($ocIn) { if ($ocIn -match '^[A-Za-z0-9._-]{2,60}$') { $lawOc = $ocIn } else { Write-Host 'OC 형식이 올바르지 않아 저장하지 않았습니다.' -ForegroundColor Yellow } }
# 실투자 1단계(INVEST-LIVE-STAGE1-001): 이 PC가 '목사님이 OTP로 승인한 소액 주문'을 토스로 보낼지 여부
$orderOn = $existing['TOSS_ORDER_ENABLED']
$ans = Read-Host "이 PC에서 승인된 소액 실주문(1회 최대 10만원)을 토스로 보내도록 허용할까요? (y/N) [현재: $(if ($orderOn -eq 'true') {'허용'} else {'꺼짐'})]"
if ($ans -match '^[yY]') { $orderOn = 'true' } elseif ($ans -match '^[nN]') { $orderOn = 'false' } elseif (-not $orderOn) { $orderOn = 'false' }
@(
  "TOSS_CLIENT_ID=$cid",
  "TOSS_CLIENT_SECRET=$csec",
  "TOSS_RELAY_SHARED_SECRET=$shared",
  "TOSS_RELAY_ID=$($env:COMPUTERNAME -replace '[^A-Za-z0-9_-]','-')",
  'TOSS_PUSH_INTERVAL_MIN=30',
  "TOSS_ORDER_ENABLED=$orderOn",
  'TOSS_ORDER_MAX_KRW=100000',
  "LAW_GO_KR_OC=$lawOc"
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
for ($try = 1; $try -le 3; $try++) {
  $out = & $node "--env-file=$EnvFile" (Join-Path $Dir 'relay.mjs') --once 2>&1 | Out-String
  Write-Host $out
  if ($out -notmatch 'TOSS_INVALID_CLIENT') { break }
  Write-Host '토스가 client_id/secret 이 맞지 않는다고 응답했습니다(허용 IP와 무관). 토스 PC웹 > 설정 > Open API 에서 값을 다시 복사해 입력해 주세요.' -ForegroundColor Yellow
  if ($try -eq 3) { break }
  $cid = (Read-Secret 'client_id 다시 붙여넣기').Trim()
  $csec = (Read-Secret 'client_secret 다시 붙여넣기').Trim()
  (Get-Content $EnvFile) -replace '^TOSS_CLIENT_ID=.*', "TOSS_CLIENT_ID=$cid" -replace '^TOSS_CLIENT_SECRET=.*', "TOSS_CLIENT_SECRET=$csec" | Set-Content -Path $EnvFile -Encoding ascii
  $firstPc = $true
}
Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
Start-ScheduledTask -TaskName $TaskName

if ($firstPc) {
  $bundleOut = Join-Path ([Environment]::GetFolderPath('Desktop')) 'EKODI-toss-relay-install.txt'
  Export-Bundle @{ cid = $cid; csec = $csec; shared = $shared } $bundleOut
  Write-Host ''
  Write-Host "다른 PC용 설치파일을 바탕화면에 만들었습니다: $bundleOut" -ForegroundColor Cyan
  Write-Host 'USB·구글드라이브로 다른 PC에 옮긴 뒤 같은 명령을 실행하고, 파일을 끌어다 놓으면 됩니다. 설치가 끝나면 파일은 지워 주세요.'
}
Set-Clipboard -Value $shared
Write-Host ''
Write-Host '== 설치 완료 ==' -ForegroundColor Green
Write-Host "1) 토스증권 PC웹 > 설정 > Open API > 허용 IP 에 등록할 이 PC의 공인 IP:  $ip"
Write-Host '   (여러 PC를 쓰면 각 PC의 IP를 모두 등록. 집·교회가 같은 인터넷이면 IP가 같습니다)'
if (-not $firstPc) { Write-Host '2) Cloudflare 등록은 첫 PC 때 이미 했다면 건너뛰세요.' }
Write-Host '2) Cloudflare EKODI Production > ekodi-auth-api > 설정 > 변수 및 비밀 에 비밀 2개 등록:'
Write-Host '     TOSS_RELAY_SHARED_SECRET = (방금 클립보드에 복사됨, 그대로 붙여넣기)'
Write-Host '     INVEST_TOSS_READONLY_ENABLED = true'
Write-Host '3) 확인: https://ekodi.kr/api/control/invest/toss-relay/health'
if ($lawOc) {
  Write-Host "4) 법제처 Open API 마이페이지(https://open.law.go.kr/LSO/openApi/cuAskList.do) > 수정 > 서버장비의 IP주소 에 이 PC의 공인 IP 추가:  $ip"
  Write-Host '   확인: https://ekodi.kr/api/control/policy/law-facts'
}
Write-Host "실주문 허용: $(if ($orderOn -eq 'true') {'예 (1회 최대 10만원, OTP 승인 건만)'} else {'아니오 (조회만)'})"
Write-Host '끄기: 작업 스케줄러에서 "EKODI Toss Readonly Relay" 사용 안 함, 또는 토스 PC웹에서 키 폐기'
