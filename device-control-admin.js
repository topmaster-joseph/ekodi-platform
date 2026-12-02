(() => {
  'use strict';

  const API_BASE = 'https://ekodi.kr';
  const TOKEN_KEY = 'ekodi-auth-token';
  const WINDOWS_AGENT_URL = 'https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/main/tools/ekodi-device-agent/windows/ekodi-device-agent.ps1';
  const BOOTSTRAP_URL = '/ekodi-device-bootstrap.cmd';
  const LATEST_POS_AGENT_VERSION = '0.2.0';
  const POS_TARGET_LABELS = Object.freeze({vpos:'POS',mukkebi:'먹깨비',ddangyo:'땡겨요',naver_order:'네이버 주문',smartcon:'스마트콘',delivery:'배달주문',takeout:'포장주문',reservation:'예약'});
  const POS_STORE_LABELS = Object.freeze({jadam:'자담치킨',pizzamaru:'피자마루',yogurt:'요거트퍼플'});
  // EKODI POS Agent devices report status only (outbound heartbeat) and never accept remote commands.
  function posAgentStatus(device) {
    if (device?.capabilities?.posAgent !== true) return null;
    const pos = device.settings?.posAgent;
    return pos && typeof pos === 'object' ? pos : {};
  }
  function versionBehind(current, latest) {
    const a = String(current || '').split('.').map(Number), b = String(latest).split('.').map(Number);
    for (let i = 0; i < 3; i += 1) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) < (b[i] || 0); }
    return false;
  }
  function posAgentSummary(device, pos) {
    const box = document.createElement('div'); box.className = 'ekodi-pos-agent-summary'; box.dataset.posAgentSummary = 'v1';
    const targets = Array.isArray(pos.targets) ? pos.targets : [];
    const configured = targets.filter(row => row && row.configured);
    const stores = (Array.isArray(pos.stores) ? pos.stores : []).map(id => POS_STORE_LABELS[id] || id).join(' · ') || '매장 미지정';
    const outdated = versionBehind(pos.version, LATEST_POS_AGENT_VERSION);
    box.innerHTML = '<strong></strong><span class="pos-summary-meta"></span><span class="pos-summary-programs"></span><small>상태 보고 전용 기기입니다. 원격 명령은 보내지 않으며 Windows를 원격 제어하지 않습니다.</small>';
    box.querySelector('strong').textContent = `POS Agent ${pos.version || '확인 전'}${outdated ? ' · 업데이트 필요' : pos.version ? ' · 최신' : ''}`;
    box.querySelector('.pos-summary-meta').textContent = `${stores} · 설정 ${configured.length}개 · 실행 ${targets.filter(row => row && row.running).length}개${pos.reportedAt ? ' · 보고 ' + timeLabel(pos.reportedAt) : ''}`;
    box.querySelector('.pos-summary-programs').textContent = configured.length
      ? configured.map(row => `${POS_TARGET_LABELS[row.id] || row.id} ${row.running ? '실행중' : '미실행'}`).join(' · ')
      : '설정된 프로그램이 아직 없습니다. 이 PC에서 진단 후 매핑하세요.';
    return box;
  }
  const POWER_COMMANDS = [
    ['power.always_on', '항상 켜짐', '절전 없음 · 화면 AC 30분 / 배터리 15분'],
    ['power.presentation', '프레젠테이션', '화면과 절전을 모두 끄지 않음'],
    ['power.normal', '일반 모드', '일반적인 화면·절전 시간 적용'],
    ['power.restore', '원상복구', 'EKODI 적용 전 전원 계획으로 복원'],
  ];
  const TYPE_FALLBACK = Object.freeze({
    pc: { id:'pc', label:'PC', icon:'⊞', managementMode:'managed', enrollment:'windows-agent', remoteCommandLevel:'managed', autoExecution:'desktop-only' },
    pos: { id:'pos', label:'POS', icon:'▤', managementMode:'limited', enrollment:'windows-agent', remoteCommandLevel:'observe', autoExecution:'never' },
    kiosk: { id:'kiosk', label:'키오스크', icon:'▣', managementMode:'limited', enrollment:'windows-agent', remoteCommandLevel:'observe', autoExecution:'never' },
    tablet: { id:'tablet', label:'태블릿', icon:'▯', managementMode:'limited', enrollment:'windows-agent', remoteCommandLevel:'observe', autoExecution:'never' },
    sensor: { id:'sensor', label:'센서', icon:'⌁', managementMode:'observe', enrollment:'inventory', remoteCommandLevel:'none', autoExecution:'never' },
    robot: { id:'robot', label:'서비스로봇', icon:'◇', managementMode:'observe', enrollment:'inventory', remoteCommandLevel:'none', autoExecution:'never' },
    other: { id:'other', label:'기타 기기', icon:'○', managementMode:'observe', enrollment:'inventory', remoteCommandLevel:'none', autoExecution:'never' },
  });
  const OBSERVE_COMMANDS = Object.freeze({
    pos: new Set(['diagnostics.collect','network.diagnose','printers.diagnose','updates.scan']),
    kiosk: new Set(['diagnostics.collect','network.diagnose','updates.scan']),
    tablet: new Set(['diagnostics.collect','network.diagnose','updates.scan']),
    sensor: new Set(), robot: new Set(), other: new Set(),
  });
  // EKODI-INTERACTIVE-AUTH-001 (shared contract: interactive-auth-session.js)
  const EXTERNAL_AUTH_SERVICES = Object.freeze({
    'korail-ticket': Object.freeze({
      id: 'korail-ticket', label: '코레일 · KTX 승차권 로그인',
      host: 'www.korail.com',
      guide: 'https://www.korail.com/ticket/reserve/guide/faq',
    }),
    'factchat-mokpo': Object.freeze({
      id: 'factchat-mokpo', label: 'FactChat · 국립목포대학교 기관계정',
      host: 'mokpo.factchat.bot',
      guide: 'https://docs.mindlogic.ai/docs/general/baze/getting-started/introduction',
    }),
    'domeggook-business': Object.freeze({
      id: 'domeggook-business', label: '도매꾹 · 에코디비즈 사업자 인증',
      host: 'www.domeggook.com',
      guide: 'https://openapi.domeggook.com/ko/articles/%EB%A1%9C%EA%B7%B8%EC%9D%B8-e4aaf7c2',
    }),
  });
  const externalAuthService = () => EXTERNAL_AUTH_SERVICES[new URLSearchParams(location.search).get('externalAuth')] || EXTERNAL_AUTH_SERVICES['factchat-mokpo'];
  const EXTERNAL_AUTH_STATE_LABELS = Object.freeze({
    awaiting_local_consent:'PC 사용자 동의 대기', declined:'PC에서 거부·무응답', launching:'창 여는 중',
    login_required:'로그인 대기 (PC에서 직접 입력)', authenticated:'로그인 확인됨', verifying:'점검 중',
    verified:'읽기 전용 점검 완료', closing:'종료 중', closed:'종료·프로필 삭제', expired:'만료·프로필 삭제', failed:'실패',
  });
  const CONFIRM_MESSAGES = {
    'computer.auth_session.start': '선택한 PC에 선택한 외부 서비스 공식 로그인 창을 EKODI 전용 임시 브라우저로 엽니다.\n\n• PC 화면에 동의창이 먼저 뜨며, PC 앞의 본인이 [예]를 눌러야 열립니다.\n• 비밀번호·인증번호는 열린 창의 공식 서비스 페이지에만 직접 입력하세요. EKODI·AI·채팅으로 보내지 마세요.\n• 기존 Opera/Chrome/Edge 프로필은 사용하지 않으며 30분 후 자동 종료·삭제됩니다.\n\n진행할까요?',
    'computer.auth_session.verify': '로그인된 외부 서비스 화면에서 허용된 메뉴 표시만 읽기 전용으로 점검합니다.\n파일 업로드·생성·크레딧 소모 작업은 실행하지 않습니다. 진행할까요?',
    'autologon.open': '자동로그인 암호는 클라우드에서 받지 않습니다. 이 PC에서 Microsoft Autologon 창을 열까요?',
    'file_extensions.show': '선택한 Windows PC의 Agent 실행 계정에서 파일 확장자(.pdf, .jpg, .exe 등)를 항상 표시하도록 변경합니다. 원래 설정을 PC에 백업하고 변경 후 다시 확인합니다. 진행할까요?',
    'file_extensions.restore': '이 PC에 백업된 EKODI 변경 전 파일 확장자 표시 설정으로 복원합니다. 진행할까요?',
    'power.normal': '현재 Windows 전원 시간을 일반 업무 모드로 변경합니다. 기존 전원 계획을 백업하고, 같은 기기의 원상복구 기능으로 되돌릴 수 있습니다. PC 사용자 동의를 확인했나요?',
    'power.restore': '해당 PC에 보관된 EKODI 전원 계획 백업으로 원상복구합니다. 실행할까요?',
    'maintenance.temp_cleanup': '7일 이상 지난 사용자/Windows 임시 파일만 정리합니다. 진행할까요?',
    'printing.image_preview.repair': '이미지 우클릭 인쇄가 바로 출력되지 않고 Windows 미리보기/레이아웃을 먼저 열도록 복구하고, 이후 변경도 자동 재복구할까요?',
    'printing.image_preview.restore': 'EKODI 인쇄 미리보기 강제 규칙을 해제하고 최초 변경 전 사용자 설정으로 복원할까요?',
    'updates.install': '대기 중인 Windows 소프트웨어 업데이트를 설치합니다. EKODI는 자동 재부팅하지 않습니다. 진행할까요?',
    'profile.workstation.apply': '바탕화면과 시작 메뉴에 EKODI 업무 바로가기를 구성할까요?',
    'profile.workstation.restore': 'EKODI가 만든 업무 바로가기를 제거할까요?',
    'software.localai.install': 'Ollama와 Claude Code CLI를 이 컴퓨터에 설치하고 로컬 경량 모델을 검증할까요?',
    'agent.self_update': '공식 EKODI Agent로 업데이트하고 원클릭 연결 프로토콜을 다시 등록할까요?',
    'computer.browser.canary': '사용자 화면·입력·클립보드를 건드리지 않는 전용 headless 브라우저 canary를 실행할까요?',
    'computer.desktop.canary': 'EKODI 자체 Hyper-V에서 임시 격리 VM을 생성·부팅·폐기하는 canary를 실행할까요? 사용자 화면과 입력은 사용하지 않습니다.',
    'computer.desktop.guest.canary': '네트워크가 없는 임시 EKODI VM에서 Guest Agent가 실제 작업을 실행하고 결과 영수증을 반환하는 canary를 실행할까요? 실제 사용자 데스크톱에는 접근하지 않습니다.',
    'computer.desktop.ui.canary': '임시 EKODI VM 내부의 독립 UI를 의미 기반 UI Automation으로 제어하는 canary를 실행할까요? 실제 사용자 화면·키보드·마우스는 사용하지 않습니다.',
    'computer.desktop.session.canary': 'bounded-v1 격리 세션 executor canary를 실행할까요? 임시 VM 안의 허용된 UI 작업만 검증하며 사용자 화면은 사용하지 않습니다.',
    'computer.desktop.session.execute': 'EKODI 자체 격리 VM에서 bounded-v1 테스트 작업을 실행할까요? 원문 입력은 결과에 반환되지 않으며 사용자 화면·입력은 사용하지 않습니다.',
    'startup.disable': '이 시작 프로그램을 비활성화할까요? EKODI가 복원 정보를 로컬에 보관합니다.',
    'startup.restore': '이 시작 프로그램을 다시 활성화할까요?',
  };
  let timer = null;
  let currentEnrollmentUrl = '';
  let currentEnrollmentInstaller = '';
  let deviceCatalog = Object.values(TYPE_FALLBACK);
  let currentDevices = [];
  const WINDOWS_PERFORMANCE_URL = '/admin/ops/devices/windows-performance';
  const AUTOLOGON_URL = '/admin/ops/devices/autologon';
  const FILE_EXTENSIONS_URL = '/admin/ops/devices/file-extensions';
  function fileExtensionsRoute() {
    return window.location.pathname.replace(/\/$/, '') === FILE_EXTENSIONS_URL;
  }
  function autologonRoute() {
    return window.location.pathname.replace(/\/$/, '') === AUTOLOGON_URL;
  }
  function windowsPerformanceRoute() {
    return window.location.pathname.replace(/\/$/, '') === WINDOWS_PERFORMANCE_URL;
  }
  let activeType = windowsPerformanceRoute() || autologonRoute() || fileExtensionsRoute() ? 'pc' : 'all';
  let rosterStatus = 'all';
  let rosterSearch = '';
  let showRetiredGroups = false;
  const openRosterGroups = new Set();
  const openRosterRecords = new Set();
  const closedRosterRecords = new Set();
  const openRosterAdvanced = new Set();

  function authHeaders(json = false) {
    const token = sessionStorage.getItem(TOKEN_KEY) || '';
    return { authorization: `Bearer ${token}`, ...(json ? { 'content-type': 'application/json' } : {}) };
  }

  async function request(path, options = {}) {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: { ...authHeaders(Boolean(options.body)), ...(options.headers || {}) },
      cache: 'no-store',
    });
    let data = {};
    try { data = await response.json(); } catch {}
    if (!response.ok) throw new Error(data.error || `Device Control API 오류 (${response.status})`);
    return data;
  }

  function setPageTitle(value) {
    const title = document.querySelector('#pageTitle');
    if (title) title.textContent = value;
  }

  function showDevices() {
    const panels = window.EKODIAdminPanels;
    if (panels?.activate) {
      panels.activate('devices');
    } else {
      document.querySelectorAll('[data-panel]').forEach(panel => {
        const targets = String(panel.dataset.panel || '').split(' ');
        panel.classList.toggle('hidden-panel', !targets.includes('devices'));
      });
      document.querySelectorAll('.sidebar .nav').forEach(item => item.classList.remove('active'));
      document.querySelector('[data-device-control-nav]')?.classList.add('active');
      setPageTitle(fileExtensionsRoute() ? 'Windows 파일 확장자 표시' : autologonRoute() ? 'PC 자동 로그인' : '로컬컴퓨터·기기');
      if (location.hash !== '#devices' && !windowsPerformanceRoute() && !autologonRoute() && !fileExtensionsRoute()) history.replaceState(null, '', '#devices');
    }
    document.querySelector('.sidebar')?.classList.remove('open');
    loadDevices();
  }

  function statusLabel(status) {
    return ({ online: '온라인', stale: '응답 지연', offline: '오프라인', enrolled: '등록됨', inventory: '관찰 등록', revoked: '해제됨' })[status] || status;
  }

  function timeLabel(value) {
    if (!value) return '아직 확인 없음';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString('ko-KR');
  }

  function commandLabel(type) {
    const labels = {
      'power.always_on': '항상 켜짐', 'power.presentation': '프레젠테이션', 'power.normal': '일반 모드', 'power.restore': '원상복구',
      'lock.resume_off': '복귀 잠금 해제', 'lock.resume_on': '복귀 잠금 사용', 'autologon.open': '자동로그인 관리',
      'file_extensions.status': '확장자 표시 상태 확인', 'file_extensions.show': '파일 확장자 표시', 'file_extensions.restore': '확장자 설정 원상복구',
      'diagnostics.collect': '전체 진단', 'network.diagnose': '네트워크 진단', 'printers.diagnose': '프린터 진단', 'printing.image_preview.status': '인쇄 미리보기 점검', 'printing.image_preview.repair': '인쇄 미리보기 복구', 'printing.image_preview.restore': '인쇄 미리보기 원상복구', 'startup.scan': '시작프로그램 확인',
      'startup.disable': '시작프로그램 해제', 'startup.restore': '시작프로그램 복원', 'maintenance.temp_cleanup': '임시파일 정리',
      'updates.scan': '업데이트 확인', 'updates.install': '업데이트 설치', 'profile.workstation.apply': 'EKODI 업무환경',
      'profile.workstation.restore': '업무환경 복원', 'agent.self_update': 'Agent 업데이트', 'software.localai.install': 'Ollama·Claude 설치', 'software.localai.verify': '로컬 AI 실증', 'computer.browser.canary': 'BG Browser Canary',
      'computer.agent.status': 'Agent 상태', 'computer.system.read': '시스템 상태', 'computer.process.list': '프로세스 보기', 'computer.desktop.probe': '격리 데스크톱 점검', 'computer.desktop.canary': '격리 VM Canary', 'computer.desktop.guest.canary': 'Guest 실행 Canary', 'computer.desktop.ui.canary': 'Guest UI Canary', 'computer.desktop.session.canary': 'Session Canary', 'computer.desktop.session.execute': '격리 Session 실행',
      'computer.auth_session.start': '외부 로그인 창 열기', 'computer.auth_session.verify': '외부 서비스 읽기 점검', 'computer.auth_session.close': '외부 인증 세션 종료',
    };
    return labels[type] || type;
  }

  function commandStatus(status) {
    return ({ queued: '대기', assigned: '배정됨', claimed: '처리 중', succeeded: '완료', failed: '실패', cancelled: '취소' })[status] || status;
  }

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
  }

  function typeInfo(deviceOrType) {
    const id = typeof deviceOrType === 'string' ? deviceOrType : (deviceOrType?.management?.type || 'pc');
    return deviceCatalog.find(item => item.id === id) || TYPE_FALLBACK[id] || TYPE_FALLBACK.other;
  }

  function isInventory(device) { return device.management?.source === 'inventory' || device.platform === 'inventory'; }
  function capability(device, name) { return device.capabilities?.[name] === true; }
  function commandAllowed(device, type) {
    if (isInventory(device)) return false;
    const deviceType = device.management?.type || 'pc';
    if (deviceType === 'pc') return true;
    return OBSERVE_COMMANDS[deviceType]?.has(type) === true;
  }

  function utf16leBase64(value) {
    const text = String(value || '');
    let binary = '';
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      binary += String.fromCharCode(code & 255, code >>> 8);
    }
    return btoa(binary);
  }

  function buildEnrollmentInstaller(enrollmentCode) {
    const code = String(enrollmentCode || '').trim();
    if (!/^EKD-[A-F0-9]{20}$/.test(code)) throw new Error('기기 연결 코드 형식이 올바르지 않습니다.');
    const ps = [
      "$ErrorActionPreference='Stop'",
      "$stage='tls'",
      "$p=Join-Path $env:TEMP ('ekodi-device-agent-'+[guid]::NewGuid().ToString('N')+'.ps1')",
      "try {",
      "try {[Net.ServicePointManager]::SecurityProtocol=[Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12} catch {throw '[EKB-216][tls] TLS 1.2를 사용할 수 없습니다. Windows 업데이트와 .NET/TLS 설정을 확인하세요.'}",
      "$stage='download'",
      "Invoke-WebRequest -UseBasicParsing '" + WINDOWS_AGENT_URL + "' -OutFile $p -ErrorAction Stop -TimeoutSec 45",
      "$stage='validate'",
      "$source=Get-Content -LiteralPath $p -Raw -Encoding UTF8 -ErrorAction Stop",
      "if($source -notmatch '\\$AgentVersion\\s*='){throw '[EKB-213][validate] Agent 파일 식별 검증 실패'}",
      "$tokens=$null;$errors=$null",
      "$null=[System.Management.Automation.Language.Parser]::ParseInput($source,[ref]$tokens,[ref]$errors)",
      "if($errors.Count -gt 0){throw '[EKB-214][validate] Agent PowerShell 구문 검증 실패'}",
      "$stage='install'",
      "& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $p -Install -EnrollmentCode '" + code + "' -ApiBase '" + API_BASE + "'",
      "if($LASTEXITCODE -ne 0){throw ('[EKB-215][install] 설치 프로세스 종료 코드 '+$LASTEXITCODE)}",
      "} catch { if($stage -eq 'download' -and $_.Exception.Message -match 'SSL|TLS|보안 채널|secure channel'){Write-Host '[EKB-217][tls] HTTPS 연결 실패: PC 시간, Windows 루트 인증서, TLS 1.2 및 프록시 설정을 확인하세요.' -ForegroundColor Yellow};Write-Host ('[EKB-219]['+$stage+'] '+$_.Exception.Message) -ForegroundColor Red;exit 1 }",
      "finally { Remove-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue }",
    ].join('\n'); // Preserve the try/catch/finally grammar: ';finally' executes as a command on Windows PowerShell 5.1.
    const encoded = utf16leBase64(ps);
    return [
      '@echo off',
      'setlocal',
      'chcp 65001 >nul',
      'title EKODI PC 연결',
      'echo EKODI에 이 PC를 연결합니다.',
      'echo Windows 관리자 승인창이 나타나면 [예]를 누르세요.',
      'echo.',
      'where powershell.exe >nul 2>&1',
      'if errorlevel 1 (',
      '  echo [EKB-210][powershell_missing] Windows PowerShell을 찾을 수 없습니다.',
      '  echo Windows 관리자에게 PowerShell 설치 및 실행 정책을 확인하세요.',
      '  pause',
      '  exit /b 1',
      ')',
      'powershell.exe -NoProfile -NonInteractive -Command "exit 0" >nul 2>&1',
      'if errorlevel 1 (',
      '  echo [EKB-211][powershell_blocked] Windows 보안 또는 조직 정책이 PowerShell 시작을 거부했습니다.',
      '  echo 앱 제어 및 Windows 보안 차단 기록을 확인하세요. 보안 설정을 해제하지 않습니다.',
      '  pause',
      '  exit /b 1',
      ')',
      `powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}`,
      'if errorlevel 1 (',
      '  echo.',
      '  echo [EKB-212][enrollment] EKODI PC 연결 작업이 완료되지 않았습니다.',
      '  echo 위쪽 EKA 단계 오류를 확인하고 다른 EKODI 설치 창을 닫은 뒤 다시 시도하세요.',
      '  echo Windows 앱 제어 차단 기록을 확인하되 보안 기능을 해제하지 마세요.',
      '  pause',
      '  exit /b 1',
      ')',
      'echo.',
      'echo EKODI PC 연결이 완료되었습니다. 이 창을 닫아도 됩니다.',
      'pause',
      'endlocal',
    ].join('\r\n');
  }

  function downloadEnrollmentInstaller() {
    if (!currentEnrollmentInstaller) return;
    const blob = new Blob([currentEnrollmentInstaller], { type:'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'EKODI_PC_연결.cmd';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function launchProtocol(url) {
    if (!url) return;
    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.src = url;
    document.body.append(frame);
    window.setTimeout(() => frame.remove(), 1800);
  }

  async function issueCommand(device, type, button, payload = {}) {
    if (!commandAllowed(device, type)) return;
    const message = CONFIRM_MESSAGES[type];
    if (message && !confirm(message)) return;
    button.disabled = true;
    const original = button.textContent;
    button.textContent = '전송 중…';
    try {
      await request(`/api/control/devices/${encodeURIComponent(device.id)}/commands`, {
        method: 'POST',
        body: JSON.stringify({ type, payload, confirmed: Boolean(message) }),
      });
      button.textContent = '대기열 등록 ✓';
      window.setTimeout(loadDevices, 800);
    } catch (error) {
      button.textContent = '실패';
      alert(error.message);
    } finally {
      window.setTimeout(() => { button.disabled = false; button.textContent = original; }, 1400);
    }
  }

  function makeActionButton(device, type, label, className = 'ghost', payload = {}, disabled = false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.disabled = disabled || device.status === 'revoked' || !commandAllowed(device, type);
    if (!commandAllowed(device, type)) button.title = `${typeInfo(device).label} 정책에서는 이 원격 작업을 허용하지 않습니다.`;
    button.addEventListener('click', () => issueCommand(device, type, button, payload));
    return button;
  }

  function latestCommandMarkup(commands = []) {
    if (!commands.length) return '<p class="device-command-empty">아직 실행한 작업이 없습니다.</p>';
    return `<div class="device-command-history">${commands.slice(0, 4).map(command => `
      <div class="device-command-row" data-status="${command.status}">
        <span>${commandLabel(command.type)}</span><strong>${commandStatus(command.status)}</strong>
        <small>${timeLabel(command.completedAt || command.claimedAt || command.issuedAt)}${command.result?.message ? ` · ${escapeHtml(command.result.message)}` : ''}</small>
      </div>`).join('')}</div>`;
  }

  function healthMarkup(device) {
    if (device.health?.score == null) {
      return `<div class="device-health device-health-observe"><div class="device-score"><strong>—</strong><span>${escapeHtml(device.health?.label || '연결 준비')}</span></div><p>전용 어댑터가 연결되기 전에는 상태를 추정하지 않습니다.</p></div>`;
    }
    const health = device.health || { score: 100, label: '확인 전', recommendations: [] };
    const system = device.settings?.health?.system || device.diagnostics?.system || {};
    const storage = device.settings?.health?.storage || device.diagnostics?.storage || {};
    const minDisk = Array.isArray(storage.volumes) && storage.volumes.length
      ? Math.min(...storage.volumes.map(volume => Number(volume.freePct)).filter(Number.isFinite))
      : null;
    return `
      <div class="device-health" data-score="${health.score}">
        <div class="device-score"><strong>${health.score}</strong><span>/100 · ${escapeHtml(health.label)}</span></div>
        <div class="device-health-stats">
          <span><small>CPU</small><b>${system.cpuLoadPct ?? '—'}%</b></span>
          <span><small>메모리</small><b>${system.memoryUsedPct ?? '—'}%</b></span>
          <span><small>최소 여유</small><b>${Number.isFinite(minDisk) ? `${Math.round(minDisk)}%` : '—'}</b></span>
          <span><small>업타임</small><b>${system.uptimeHours != null ? `${Math.round(system.uptimeHours)}h` : '—'}</b></span>
        </div>
      </div>`;
  }

  function recommendationPanel(device) {
    const wrap = document.createElement('div');
    wrap.className = 'device-ai-recommendations';
    const items = device.health?.recommendations || [];
    const heading = document.createElement('div');
    heading.className = 'device-subhead';
    heading.innerHTML = '<h3>운영 제안</h3><span>기기유형 · 상태 · 정책 기반</span>';
    wrap.append(heading);
    if (!items.length) {
      const clear = document.createElement('p'); clear.className = 'device-command-empty'; clear.textContent = '현재 즉시 처리할 권장 항목이 없습니다.'; wrap.append(clear); return wrap;
    }
    items.forEach(item => {
      const row = document.createElement('div'); row.className = 'device-recommendation'; row.dataset.level = item.level || 'low';
      const text = document.createElement('div');
      const strong = document.createElement('strong'); strong.textContent = item.title || '권장 작업';
      const small = document.createElement('small'); small.textContent = item.detail || '';
      text.append(strong, small);
      row.append(text);
      if (item.action && commandAllowed(device, item.action)) row.append(makeActionButton(device, item.action, '실행', 'secondary'));
      else { const policy = document.createElement('span'); policy.className = 'device-policy-state'; policy.textContent = '관찰'; row.append(policy); }
      wrap.append(row);
    });
    return wrap;
  }

  function diagnosticSummary(device) {
    const panel = document.createElement('div'); panel.className = 'device-diagnostic-summary';
    if (isInventory(device)) {
      panel.innerHTML = `<span><small>관리 방식</small><strong>관찰 등록</strong></span><span><small>원격명령</small><strong>차단</strong></span><span><small>자동배정</small><strong>제외</strong></span>`;
      return panel;
    }
    const diagnostics = device.diagnostics || {};
    const updates = diagnostics.updates || {}, network = diagnostics.network || {}, printers = diagnostics.printers || {}, startup = diagnostics.startup || {};
    panel.innerHTML = `
      <span><small>최근 정밀진단</small><strong>${device.diagnosticsAt ? timeLabel(device.diagnosticsAt) : '아직 없음'}</strong></span>
      <span><small>업데이트</small><strong>${updates.pendingCount ?? '—'}개 대기</strong></span>
      <span><small>네트워크</small><strong>${network.apiReachable === true ? '정상' : network.apiReachable === false ? '점검' : '—'}</strong></span>
      <span><small>프린터</small><strong>${printers.issueCount ?? '—'}개 문제</strong></span>
      <span><small>시작항목</small><strong>${startup.count ?? '—'}개</strong></span>`;
    return panel;
  }

  function latestCommandByType(device, type) {
    const commands = device.recentCommands || [];
    return commands.find(command => command.type === type && command.status === 'succeeded')
      || commands.find(command => command.type === type)
      || null;
  }

  function remainingLabel(expiresAt) {
    const ms = new Date(expiresAt || '').getTime() - Date.now();
    if (!Number.isFinite(ms)) return '만료 시각 미확인';
    if (ms <= 0) return '만료됨';
    const minutes = Math.floor(ms / 60000);
    return `${minutes}분 ${Math.floor((ms % 60000) / 1000)}초 남음`;
  }

  function externalAuthPanel(device) {
    const service = externalAuthService();
    const box = document.createElement('details');
    box.className = 'device-details device-external-auth';
    box.dataset.externalAuthService = service.id;
    const session = device.settings?.interactiveAuthSession || null;
    const live = session && session.service === service.id && ['awaiting_local_consent','launching','login_required','authenticated','verifying','verified'].includes(session.state);
    const wanted = new URLSearchParams(location.search).get('externalAuth') === service.id;
    box.open = Boolean(live) || (wanted && device.status === 'online');
    box.innerHTML = '<summary>외부 서비스 인증·검증 · '+service.label+'</summary>';
    const supported = capability(device, 'interactiveAuthSession') &&
      (service.id !== 'domeggook-business' || capability(device, 'domeggookNativeAuth')) &&
      (service.id !== 'korail-ticket' || capability(device, 'korailNativeAuth'));

    const intro = document.createElement('p');
    intro.className = 'device-remote-note';
    intro.textContent = '이 PC에 EKODI 전용 임시 브라우저로 '+service.label+' 공식 로그인 창을 엽니다. 로그인은 PC 앞의 본인이 공식 페이지에 직접 합니다. EKODI는 비밀번호·인증번호·쿠키를 받지 않고, 사용자 Opera/Chrome/Edge와 키보드·마우스·클립보드를 건드리지 않습니다.';

    if (service.id === 'korail-ticket') {
      const guard = document.createElement('p');
      guard.className = 'device-remote-note';
      guard.textContent = '로그인 상태만 확인합니다. 승객정보·좌석현황·운임·승차권·결제정보는 EKODI로 수집하지 않습니다. 좌석 선택·예매·결제는 이 인증 화면에서 자동으로 수행하지 않으며 코레일 공식 화면에서 직접 진행해야 합니다.';
      box.append(guard);
    }
    const status = document.createElement('div');
    status.className = 'device-remote-summary-card';
    const stateText = session ? (EXTERNAL_AUTH_STATE_LABELS[session.state] || '확인 필요') : '세션 없음';
    status.innerHTML = '<small></small><strong></strong><span></span>';
    status.querySelector('small').textContent = `${service.label} · Agent ${supported ? '지원' : '업데이트 필요'} · 기기 ${statusLabel(device.status)}`;
    status.querySelector('strong').textContent = stateText;
    status.querySelector('span').textContent = session
      ? [
        live ? remainingLabel(session.expiresAt) : `종료 ${timeLabel(session.updatedAt)}`,
        session.browser ? `브라우저 ${session.browser}(임시 프로필)` : '',
        session.currentHost ? `현재 ${session.currentHost}` : '',
        session.observedHosts?.length ? `경유 ${session.observedHosts.join(', ')}` : '',
        session.profileRemoved ? '임시 프로필 삭제 확인' : '',
        session.errorCode ? `오류 ${session.errorCode}` : '',
      ].filter(Boolean).join(' · ')
      : (supported ? '“로그인 창 열기”를 누르면 PC 화면에 동의창이 먼저 표시됩니다.' : '먼저 “Agent 업데이트”를 실행하세요.');

    const actions = document.createElement('div');
    actions.className = 'device-inline-actions device-remote-actions';
    const sessionId = session?.sessionId || '';
    actions.append(
      makeActionButton(device, 'computer.auth_session.start', live ? '새 로그인 창으로 다시 시작' : '로그인 창 열기', 'primary',
        { service: service.id, userWillSignInPersonally: true, ttlMinutes: 30 }, !supported || device.status !== 'online'),
      makeActionButton(device, 'computer.auth_session.verify', '로그인 후 읽기 전용 점검', 'secondary',
        { sessionId, service: service.id, readOnlyAcknowledged: true }, !supported || !live || !sessionId),
      makeActionButton(device, 'computer.auth_session.close', '세션 즉시 종료·삭제', 'ghost',
        { sessionId }, !live),
    );

    const result = document.createElement('div');
    result.className = 'device-remote-result';
    const verifyCommand = latestCommandByType(device, 'computer.auth_session.verify');
    const verification = verifyCommand?.result?.interactiveAuth?.verification;
    if (verification && verification.sessionId === sessionId) {
      const wrap = document.createElement('div');
      wrap.className = 'device-remote-processes';
      wrap.innerHTML = '<div class="device-subhead"><h3>기능별 확인 결과</h3><span></span></div>';
      wrap.querySelector('.device-subhead span').textContent = service.id === 'korail-ticket'
        ? `${timeLabel(verification.checkedAt)} · ${verification.authenticated ? '로그인 상태 확인' : '로그인 확인 안 됨'} · 예약·결제 미실행`
        : `${timeLabel(verification.checkedAt)} · ${verification.authenticated ? '로그인 상태' : '로그인 전'} · 메뉴 라벨 ${verification.menuLabelCount}개 확인`;
      const list = document.createElement('div');
      list.className = 'device-remote-process-list';
      (verification.features || []).forEach(feature => {
        const row = document.createElement('div');
        const name = document.createElement('strong'); name.textContent = feature.label;
        const menu = document.createElement('span'); menu.textContent = feature.menuVisible ? '메뉴 표시됨' : '메뉴 미발견(확인필요)';
        const exec = document.createElement('span'); exec.textContent = '실행 검증: 미실시 · 크레딧 확인 후 별도 승인 필요';
        row.append(name, menu, exec);
        list.append(row);
      });
      wrap.append(list);
      if (verification.usageLines?.length) {
        const usage = document.createElement('p');
        usage.className = 'device-remote-note';
        usage.textContent = `크레딧·사용량 화면 문구: ${verification.usageLines.join(' / ')}`;
        wrap.append(usage);
      }
      result.append(wrap);
    }
    const evidence = (device.recentCommands || []).filter(command => String(command.type || '').startsWith('computer.auth_session.')).slice(0, 4);
    if (evidence.length) {
      const log = document.createElement('div');
      log.className = 'device-history';
      log.innerHTML = '<h3>세션 작업 기록</h3>';
      log.insertAdjacentHTML('beforeend', latestCommandMarkup(evidence));
      result.append(log);
    }
    box.append(intro, status, actions, result);
    if (wanted && box.open) window.setTimeout(() => box.scrollIntoView({ block: 'center' }), 50);
    return box;
  }

  function remoteComputerPanel(device) {
    const box = document.createElement('details');
    box.className = 'device-details device-remote-computer';
    box.innerHTML = '<summary>원격 컴퓨터 · 상태 보기</summary>';
    if (isInventory(device) || device.management?.type !== 'pc') {
      const p = document.createElement('p');
      p.className = 'device-command-empty';
      p.textContent = 'Native Remote Computer는 현재 검증된 PC Agent에서만 상태 조회를 제공합니다.';
      box.append(p);
      return box;
    }

    const intro = document.createElement('p');
    intro.className = 'device-remote-note';
    intro.textContent = '사용자 화면 보호가 기본입니다. 웹 작업은 Background Browser, GUI 작업은 격리 Desktop을 우선하며 최소화 창은 격리로 인정하지 않습니다.';

    const actions = document.createElement('div');
    actions.className = 'device-inline-actions device-remote-actions';
    actions.append(
      makeActionButton(device, 'computer.agent.status', 'Agent 상태', 'ghost', {}, !capability(device, 'agentStatus')),
      makeActionButton(device, 'computer.desktop.probe', '격리 데스크톱 점검', 'ghost', {}, !capability(device, 'isolatedDesktopProbe')),
      makeActionButton(device, 'computer.desktop.canary', '격리 VM Canary', 'ghost', {}, !capability(device, 'isolatedDesktopProbe')),
      makeActionButton(device, 'computer.desktop.guest.canary', 'Guest 실행 Canary', 'ghost', {}, !capability(device, 'isolatedDesktopCanary')),
      makeActionButton(device, 'computer.desktop.ui.canary', 'Guest UI Canary', 'ghost', {}, !capability(device, 'isolatedDesktopGuestCanary')),
      makeActionButton(device, 'computer.desktop.session.canary', 'Session Canary', 'ghost', {}, !capability(device, 'isolatedDesktopUiCanary')),
      makeActionButton(device, 'computer.desktop.session.execute', '격리 Session 테스트', 'secondary', {operation:'ui.text.roundtrip',text:'EKODI_SESSION_ADMIN_TEST'}, !capability(device, 'isolatedDesktop')),
      makeActionButton(device, 'computer.system.read', '시스템 상태', 'ghost', {}, !capability(device, 'computerRead')),
      makeActionButton(device, 'computer.process.list', '프로세스 보기', 'secondary', {}, !capability(device, 'processRead')),
    );

    const result = document.createElement('div');
    result.className = 'device-remote-result';
    const agentCommand = latestCommandByType(device, 'computer.agent.status');
    const systemCommand = latestCommandByType(device, 'computer.system.read');
    const processCommand = latestCommandByType(device, 'computer.process.list');
    const agent = agentCommand?.result?.agent;
    const system = systemCommand?.result?.system;
    const processes = processCommand?.result?.processes;

    const agentCard = document.createElement('div');
    agentCard.className = 'device-remote-summary-card';
    agentCard.innerHTML = `<small>Agent · 사용자 화면 보호</small><strong>${escapeHtml(agent?.version || device.agentVersion || '확인 전')}</strong><span>${agent ? `작업 ${escapeHtml(agent.taskState || 'unknown')} · Shell ${agent.persistentShell ? '열림' : '차단'} · BG Canary ${device.capabilities?.backgroundBrowserCanary ? '통과' : '대기'} · Browser Worker ${agent.backgroundBrowserReady ? '준비' : '대기'} · Desktop Probe ${agent.isolatedDesktopProbeAvailable ? '가능' : '대기'} · VM Canary ${agent.isolatedDesktopCanaryVerified ? '통과' : '대기'} · Guest Canary ${agent.isolatedDesktopGuestCanaryVerified ? '통과' : '대기'} · UI Canary ${agent.isolatedDesktopUiCanaryVerified ? '통과' : '대기'} · Session Canary ${agent.isolatedDesktopSessionCanaryVerified ? '통과' : '대기'} · Isolated Desktop ${agent.isolatedDesktopReady ? '준비' : '대기'}` : '“Agent 상태”로 최신 상태를 확인하세요.'}</span>`;

    const systemCard = document.createElement('div');
    systemCard.className = 'device-remote-summary-card';
    systemCard.innerHTML = `<small>시스템</small><strong>${system?.cpuLoadPct != null ? `CPU ${Number(system.cpuLoadPct)}%` : '확인 전'}</strong><span>${system ? `메모리 ${system.memoryUsedPct ?? '—'}% · 업타임 ${system.uptimeHours ?? '—'}h · ${escapeHtml(system.deviceClass || 'unknown')}` : '“시스템 상태”로 현재 부하를 확인하세요.'}</span>`;

    result.append(agentCard, systemCard);

    const browserAudit = agent?.browserTaskAudit;
    const auditWrap = document.createElement('div');
    auditWrap.className = 'device-remote-processes';
    const auditHead = document.createElement('div');
    auditHead.className = 'device-subhead';
    auditHead.innerHTML = '<h3>에코디 브라우저 작업 원장</h3><span>자체 실행기 작업만 표시 · 사용자 Opera 탭 제외</span>';
    auditWrap.append(auditHead);
    const records = Array.isArray(browserAudit?.recent) ? browserAudit.recent : [];
    if (!records.length) {
      const empty = document.createElement('p');
      empty.className = 'device-command-empty';
      empty.textContent = browserAudit
        ? '기록된 자체 브라우저 작업이 없습니다.'
        : 'Agent 상태를 조회하면 작업 생성 주체와 종료 검증 기록이 표시됩니다.';
      auditWrap.append(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'device-remote-process-list';
      const labels = {
        completed:'완료·정리 확인',auth_required:'인증 필요·정리 확인',
        cleanup_unverified:'종료 확인 필요',interrupted_unverified:'중단·정리 미확인',
        running:'실행 중',failed:'실패'
      };
      records.forEach(item => {
        const row = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = item.commandType || '브라우저 작업';
        const state = document.createElement('span');
        state.textContent = labels[item.state] || '확인 필요';
        const times = document.createElement('span');
        times.textContent = (item.startedAt || '시작 미확인') + ' → ' + (item.finishedAt || '종료 미확인');
        const origin = document.createElement('span');
        origin.textContent = '실행기 ' + (item.launcher || '확인 필요') + ' · 브라우저 ' +
          (item.browser || '미확인') + ' · PID ' + (item.ownedBrowserProcessId || '미확인') +
          ' · 관측 탭 ' + (item.ownedTabsObserved || 0) + ' / 닫힘 ' +
          (item.ownedTabsClosed || 0) + ' · 작업 ' + (item.commandKey || '미확인');
        row.append(title, state, times, origin);
        list.append(row);
      });
      auditWrap.append(list);
    }
    result.append(auditWrap);

    if (processes) {
      const processWrap = document.createElement('div');
      processWrap.className = 'device-remote-processes';
      const heading = document.createElement('div');
      heading.className = 'device-subhead';
      heading.innerHTML = `<h3>프로세스</h3><span>총 ${Math.max(0, Number(processes.count) || 0)}개 · 상위 ${Array.isArray(processes.items) ? processes.items.length : 0}개 표시</span>`;
      processWrap.append(heading);
      const items = Array.isArray(processes.items) ? processes.items : [];
      if (!items.length) {
        const empty = document.createElement('p');
        empty.className = 'device-command-empty';
        empty.textContent = processes.error ? '프로세스 목록을 가져오지 못했습니다.' : '표시할 프로세스가 없습니다.';
        processWrap.append(empty);
      } else {
        const list = document.createElement('div');
        list.className = 'device-remote-process-list';
        items.forEach(item => {
          const row = document.createElement('div');
          row.innerHTML = `<strong>${escapeHtml(item.name || 'unknown')}</strong><span>PID ${Math.max(0, Number(item.id) || 0)}</span><span>CPU ${item.cpuSeconds ?? '—'}s</span><span>메모리 ${item.memoryMB ?? '—'} MB</span>`;
          list.append(row);
        });
        processWrap.append(list);
      }
      result.append(processWrap);
    }

    box.append(intro, actions, result);
    return box;
  }

  function startupPanel(device) {
    const box = document.createElement('details'); box.className = 'device-details'; box.innerHTML = '<summary>시작 프로그램 관리</summary>';
    if (!commandAllowed(device, 'startup.scan')) {
      const p = document.createElement('p'); p.className = 'device-command-empty'; p.textContent = '이 기기 유형에서는 시작 프로그램 원격관리를 허용하지 않습니다.'; box.append(p); return box;
    }
    const startup = device.diagnostics?.startup || {};
    const items = Array.isArray(startup.items) ? startup.items.slice(0, 12) : [];
    const disabled = Array.isArray(startup.disabledItems) ? startup.disabledItems.slice(0, 12) : [];
    const toolbar = document.createElement('div'); toolbar.className = 'device-inline-actions';
    toolbar.append(makeActionButton(device, 'startup.scan', '목록 새로 확인', 'ghost', {}, !capability(device, 'startupManagement'))); box.append(toolbar);
    if (!items.length && !disabled.length) {
      const p = document.createElement('p'); p.className = 'device-command-empty'; p.textContent = '“목록 새로 확인”을 누르면 명령문을 노출하지 않고 항목 이름과 안전 ID만 가져옵니다.'; box.append(p); return box;
    }
    const list = document.createElement('div'); list.className = 'device-startup-list';
    items.forEach(item => { const row = document.createElement('div'); const text = document.createElement('span'); text.innerHTML = `<strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.scope)}</small>`; row.append(text, makeActionButton(device, 'startup.disable', '사용 안 함', 'ghost', { itemId: item.id }, device.status !== 'online' || !capability(device, 'startupManagement') || device.management?.remoteCommandLevel !== 'managed')); list.append(row); });
    disabled.forEach(item => { const row = document.createElement('div'); row.dataset.disabled = 'true'; const text = document.createElement('span'); text.innerHTML = `<strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.scope)} · 비활성</small>`; row.append(text, makeActionButton(device, 'startup.restore', '복원', 'secondary', { itemId: item.id }, device.status !== 'online' || !capability(device, 'startupManagement') || device.management?.remoteCommandLevel !== 'managed')); list.append(row); });
    box.append(list); return box;
  }


  // EKODI-PC-AUTOLOGON-MENU-001: only a local Windows dialog is opened.
  // The web UI never requests, sends, stores or verifies the Windows password.
  function autologonPanel(device) {
    if (device.management?.type !== 'pc' || isInventory(device) || device.capabilities?.posAgent === true) return null;
    const panel = document.createElement('section');
    panel.className = 'device-autologon-panel';
    panel.dataset.autologonPanel = 'v1';
    const title = document.createElement('h3');
    title.textContent = 'Windows 부팅·재부팅 자동 로그인';
    const explanation = document.createElement('p');
    explanation.textContent = '선택한 PC에서 Microsoft Sysinternals Autologon 설정 창만 엽니다. 자동 로그인 활성화·해제는 PC 앞의 사용자가 직접 선택합니다. EKODI는 Windows 암호를 수집하거나 설정 상태를 추정하지 않습니다.';
    const actions = document.createElement('div');
    actions.className = 'device-ops-grid';
    const available = device.status === 'online' && device.management?.remoteCommandLevel === 'managed';
    const launch = makeActionButton(device, 'autologon.open', '이 PC에서 Autologon 열기', 'primary', {}, !available);
    if (!available) launch.title = '온라인 상태의 관리형 Windows PC에서만 열 수 있습니다. 오프라인 요청은 예약하지 않습니다.';
    const official = document.createElement('a');
    official.className = 'button secondary';
    official.href = 'https://learn.microsoft.com/sysinternals/downloads/autologon';
    official.target = '_blank';
    official.rel = 'noopener noreferrer';
    official.textContent = 'Microsoft 공식 사용 안내';
    actions.append(launch, official);
    const recent = latestCommandByType(device, 'autologon.open');
    const proof = document.createElement('p');
    proof.className = 'device-performance-proof';
    proof.textContent = recent
      ? '최근 창 열기 명령: ' + commandStatus(recent.status) + ' · ' + timeLabel(recent.completedAt || recent.claimedAt || recent.issuedAt) + ' · 자동 로그인 설정 완료 여부와는 별개입니다.'
      : '창 열기 실행 기록이 없습니다. 현재 Windows 자동 로그인 설정은 별도로 확인해야 합니다.';
    const warning = document.createElement('p');
    warning.className = 'device-performance-proof';
    warning.textContent = '물리적으로 보호된 운영 PC에만 사용하세요. 잠금 화면 보호를 해제할 수 있으므로 공유·휴대용 PC에는 권장하지 않습니다.';
    panel.append(title, explanation, actions, proof, warning);
    return panel;
  }

  // EKODI-WINDOWS-FILE-EXTENSIONS-001: EKODI browser dispatches an audited
  // allowlisted command. Only the signed-in Windows Agent changes local HKCU.
  function fileExtensionsPanel(device) {
    if (device.management?.type !== 'pc' || isInventory(device) || device.capabilities?.posAgent === true) return null;
    const panel = document.createElement('section');
    panel.className = 'device-autologon-panel';
    panel.dataset.fileExtensionsPanel = 'v1';
    const title = document.createElement('h3');
    title.textContent = 'Windows 파일 확장자 표시';
    const description = document.createElement('p');
    description.textContent = '확장자(.pdf, .jpg, .exe 등)를 표시합니다. 이 웹페이지가 직접 컴퓨터를 제어하지 않고, 등록된 Windows Agent가 자기 실행 계정의 설정만 변경합니다.';
    const commandRows = Array.isArray(device.recentCommands) ? device.recentCommands.filter(row => row.type && row.type.startsWith('file_extensions.')) : [];
    const pending = commandRows.some(row => ['queued', 'assigned', 'claimed'].includes(row.status));
    const recent = commandRows[0] || null;
    const verified = commandRows.find(row => row.status === 'succeeded' && row.result?.fileExtensions) || null;
    const visibility = verified?.result?.fileExtensions?.visibility;
    const statusText = {shown:'표시 중 (Agent 검증)',hidden:'숨김 (Agent 검증)',unconfigured:'Windows 기본값 (Agent 검증)',unknown:'확인되지 않음'}[visibility] || '아직 상태를 확인하지 않았습니다.';
    const canRun = device.status === 'online' && device.management?.remoteCommandLevel === 'managed'
      && capability(device, 'fileExtensions') && !pending;
    const actions = document.createElement('div');
    actions.className = 'device-ops-grid';
    actions.append(
      makeActionButton(device, 'file_extensions.status', '현재 상태 확인', 'ghost', {}, !canRun),
      makeActionButton(device, 'file_extensions.show', '파일 확장자 표시', 'primary', {}, !canRun),
      makeActionButton(device, 'file_extensions.restore', '원래 설정 복원', 'secondary', {}, !canRun || verified?.result?.fileExtensions?.canRestore !== true),
    );
    const state = document.createElement('p');
    state.className = 'device-performance-proof';
    state.setAttribute('aria-live', 'polite');
    state.textContent = '현재 설정: ' + statusText + (verified ? ' · 확인 ' + timeLabel(verified.result.fileExtensions.checkedAt || verified.completedAt) : '')
      + (recent ? ' · 최근 작업: ' + commandLabel(recent.type) + ' ' + commandStatus(recent.status) : '');
    const note = document.createElement('p');
    note.className = 'device-performance-proof';
    note.textContent = !capability(device, 'fileExtensions')
      ? '이 PC는 아직 이 기능을 지원하지 않습니다. Agent를 최신 릴리스로 업데이트한 후 상태를 확인하세요.'
      : device.status !== 'online'
        ? 'PC가 오프라인입니다. 온라인이 된 후 다시 실행하세요. 오프라인 명령은 예약하지 않습니다.'
        : '설정은 Agent가 실행 중인 Windows 사용자에게만 적용됩니다. 변경 후 기존 파일 탐색기를 닫았다 다시 열면 화면에 반영됩니다. 사용자 계정·암호는 수집하지 않습니다.';
    panel.append(title, description, state, actions, note);
    return panel;
  }

  // EKODI-WINDOWS-PERFORMANCE-001: online Windows optimization uses only
  // the audited Device Control allowlist. This panel never calls the OS.
  function windowsPerformancePanel(device) {
    if (device.management?.type !== 'pc' || isInventory(device) || device.capabilities?.posAgent === true) return null;

    const panel = document.createElement('section');
    panel.className = 'device-windows-performance';
    panel.dataset.windowsPerformance = 'v1';
    const connected = device.status === 'online';
    const snapshot = device.settings?.health?.system || device.diagnostics?.system || {};
    const storage = device.settings?.health?.storage || device.diagnostics?.storage || {};
    const startup = device.diagnostics?.startup || {};
    const updates = device.diagnostics?.updates || {};
    // diagnosticsAt advances on ANY successful command in Device Control.
    // A genuine post-cleanup diagnosis must be backed by its own succeeded receipt.
    const telemetryAt = device.settings?.health?.generatedAt || null;
    const reportAge = telemetryAt ? Date.now() - new Date(telemetryAt).getTime() : Infinity;
    const reportFresh = connected && Number.isFinite(reportAge) && reportAge >= 0 && reportAge < 30 * 60 * 1000;
    const commands = Array.isArray(device.recentCommands) ? device.recentCommands : [];
    const lastDiagnostic = commands.find(row => row.type === 'diagnostics.collect' && row.status === 'succeeded') || null;
    const cleanup = commands.find(row => row.type === 'maintenance.temp_cleanup') || null;
    const cleanupPending = cleanup && ['queued', 'assigned', 'claimed'].includes(cleanup.status);
    const cleanupFinished = cleanup?.status === 'succeeded' && cleanup.completedAt;
    const postCleanupDiagnostic = Boolean(cleanupFinished && lastDiagnostic?.completedAt &&
      new Date(lastDiagnostic.completedAt).getTime() > new Date(cleanup.completedAt).getTime());

    const title = document.createElement('div');
    title.className = 'device-performance-heading';
    const heading = document.createElement('div');
    const eyebrow = document.createElement('small');
    eyebrow.textContent = 'WINDOWS PERFORMANCE · EKODI DEVICE AGENT';
    const h3 = document.createElement('h3');
    h3.textContent = 'Windows 성능 관리';
    const scope = document.createElement('p');
    scope.textContent = '실제 Agent가 보고한 수치입니다. 점수는 벤치마크가 아니며, 원격 실행은 기존 승인·감사 정책을 따릅니다.';
    heading.append(eyebrow, h3, scope);
    const freshness = document.createElement('strong');
    freshness.className = 'device-performance-freshness';
    freshness.textContent = !connected ? '오프라인 · 실측 중단' : reportFresh ? '최근 30분 이내 Agent 갱신' : '이전 상태 · 재확인 필요';
    title.append(heading, freshness);

    const stats = document.createElement('div');
    stats.className = 'device-performance-stats';
    function metric(label, raw, suffix, decimals = 0) {
      const cell = document.createElement('div');
      const small = document.createElement('small');
      small.textContent = label;
      const strong = document.createElement('strong');
      const n = raw === null || raw === undefined || raw === '' ? NaN : Number(raw);
      strong.textContent = Number.isFinite(n) && n >= 0 ? n.toFixed(decimals) + suffix : '—';
      cell.append(small, strong);
      stats.append(cell);
    }
    const freePct = Array.isArray(storage.volumes)
      ? storage.volumes.map(v => v?.freePct == null || v.freePct === '' ? NaN : Number(v.freePct))
        .filter(v => Number.isFinite(v) && v >= 0 && v <= 100)
      : [];
    const minFree = freePct.length ? Math.min(...freePct) : null;
    metric('CPU 점유율', snapshot.cpuLoadPct, '%');
    metric('메모리 사용률', snapshot.memoryUsedPct, '%');
    metric('디스크 최소 여유', minFree, '%');
    metric('부팅 후 경과', snapshot.uptimeHours, '시간');
    metric('시작프로그램', startup.count, '개');
    metric('대기 업데이트', updates.pendingCount, '개');

    const assessment = document.createElement('p');
    assessment.className = 'device-performance-assessment';
    const recommendations = [];
    if (!telemetryAt) recommendations.push('먼저 성능 진단을 실행하세요.');
    if (Number(snapshot.cpuLoadPct) >= 85) recommendations.push('CPU 사용률이 높게 관찰되었습니다. 프로세스를 점검하세요.');
    if (Number(snapshot.memoryUsedPct) >= 85) recommendations.push('메모리 사용량이 높습니다. 불필요한 앱을 확인하세요.');
    if (minFree !== null && minFree < 15) recommendations.push('디스크 여유가 15% 미만입니다. 사용자 확인 후 안전 정리를 검토하세요.');
    if (Number(startup.count) > 15) recommendations.push('시작프로그램을 검토하고 개별 승인으로 해제하세요.');
    if (!recommendations.length) recommendations.push('현재 수치만으로 자동 조정이 필요한 상태로 판단하지 않습니다.');
    assessment.textContent = recommendations.join(' ');

    const actions = document.createElement('div');
    actions.className = 'device-ops-grid device-performance-actions';
    actions.append(
      makeActionButton(device, 'diagnostics.collect', '성능 다시 진단', 'primary', {}, !capability(device, 'diagnostics')),
      makeActionButton(device, 'startup.scan', '시작프로그램 조회', 'ghost', {}, !capability(device, 'startupManagement')),
      makeActionButton(device, 'updates.scan', '업데이트 상태', 'ghost', {}, !capability(device, 'windowsUpdate')),
      makeActionButton(device, 'maintenance.temp_cleanup', '안전한 임시파일 정리', 'secondary', {}, !reportFresh || device.management?.remoteCommandLevel !== 'managed' || !capability(device, 'storageMaintenance') || cleanupPending),
    );

    const proof = document.createElement('p');
    proof.className = 'device-performance-proof';
    const diagnosis = (telemetryAt ? 'Agent 상태 갱신 ' + timeLabel(telemetryAt) : 'Agent 상태 기록 없음') +
      ' · ' + (lastDiagnostic?.completedAt ? '진단 영수증 ' + timeLabel(lastDiagnostic.completedAt) : '최근 정밀 진단 영수증 없음');
    let action = '아직 안전 정리 실행 기록이 없습니다.';
    if (cleanupPending) action = '임시파일 정리 ' + commandStatus(cleanup.status) + ' · 실제 완료 영수증 대기';
    else if (cleanup?.status === 'failed') action = '임시파일 정리 실패 · 재시도 전 오류 확인 필요';
    else if (cleanupFinished) {
      const freed = cleanup.result?.freedMB == null ? NaN : Number(cleanup.result.freedMB);
      const files = cleanup.result?.removedFiles == null ? NaN : Number(cleanup.result.removedFiles);
      action = '임시파일 정리 완료 ' + timeLabel(cleanup.completedAt)
        + (Number.isFinite(freed) && freed >= 0 ? ' · ' + freed.toFixed(1) + ' MB 확보' : '')
        + (Number.isFinite(files) && files >= 0 ? ' · ' + files + '개 파일' : '');
      action += postCleanupDiagnostic ? ' · 이후 재진단 기록 확인' : ' · 효과 확인을 위해 다시 진단 필요';
    }
    proof.textContent = diagnosis + ' | ' + action;

    const settings = document.createElement('details');
    settings.className = 'device-performance-settings';
    settings.open = windowsPerformanceRoute();
    const settingsTitle = document.createElement('summary');
    settingsTitle.textContent = '안전 최적화 설정 · 개별 적용 및 복원';
    const settingsIntro = document.createElement('p');
    settingsIntro.textContent = '자동 변경은 하지 않습니다. PC 사용자의 동의를 확인한 뒤 각 항목을 개별 적용하세요. 백업 없는 복원·오프라인 수정은 차단합니다.';
    const power = document.createElement('section');
    power.className = 'device-performance-power';
    const powerTitle = document.createElement('h4');
    powerTitle.textContent = '전원 계획';
    const powerNote = document.createElement('p');
    powerNote.textContent = device.settings?.powerBackupAvailable === true
      ? '이 PC에 기존 전원 계획 백업이 있습니다. 복원을 선택할 수 있습니다.'
      : '기존 전원 계획 백업이 확인되지 않았습니다. 첫 변경 시 Agent가 백업을 시도하며, 검증된 백업 없이는 복원할 수 없습니다.';
    const powerPending = commands.some(row => ['power.normal', 'power.restore'].includes(row.type) &&
      ['queued', 'assigned', 'claimed'].includes(row.status));
    const mayChange = connected && reportFresh && device.management?.remoteCommandLevel === 'managed' && !powerPending;
    const powerActions = document.createElement('div');
    powerActions.className = 'device-ops-grid device-performance-actions';
    powerActions.append(
      makeActionButton(device, 'power.normal', '일반 업무 전원 모드', 'secondary', {}, !mayChange),
      makeActionButton(device, 'power.restore', '원래 전원 계획으로 복원', 'ghost', {}, !mayChange || device.settings?.powerBackupAvailable !== true),
    );
    const powerReceipt = commands.find(row => ['power.normal', 'power.restore'].includes(row.type));
    const powerProof = document.createElement('p');
    powerProof.className = 'device-performance-proof';
    powerProof.textContent = powerReceipt
      ? commandLabel(powerReceipt.type) + ' · ' + commandStatus(powerReceipt.status) + ' · ' +
        timeLabel(powerReceipt.completedAt || powerReceipt.claimedAt || powerReceipt.issuedAt)
      : '전원 설정 실행 영수증 없음 · 현재 적용 상태를 추정하지 않습니다.';
    power.append(powerTitle, powerNote, powerActions, powerProof);
    settings.append(settingsTitle, settingsIntro, power);
    if (windowsPerformanceRoute()) settings.append(startupPanel(device));
    const policyNote = document.createElement('p');
    policyNote.className = 'device-performance-proof';
    policyNote.textContent = '시작프로그램은 개별 항목만 해제·복원합니다. Defender·방화벽·레지스트리 임의 변경, 강제 재부팅, 임의 PowerShell 실행은 제공하지 않습니다.';
    settings.append(policyNote);
    panel.append(title, stats, assessment, actions, proof, settings);
    return panel;
  }

  function managementPanel(device) {
    const box = document.createElement('div'); box.className = 'device-management-row';
    const current = device.management || { type:'pc', locationLabel:'' };
    const options = deviceCatalog.map(item => `<option value="${escapeHtml(item.id)}"${item.id === current.type ? ' selected' : ''}>${escapeHtml(item.label)}</option>`).join('');
    box.innerHTML = `<label>기기 유형<select data-device-type>${options}</select></label><label>위치<input data-device-location maxlength="120" value="${escapeHtml(current.locationLabel || '')}" placeholder="예: 목포대점 카운터"></label><button type="button" class="secondary" data-save-management>정책 저장</button>`;
    const save = box.querySelector('[data-save-management]');
    save.addEventListener('click', async () => {
      const nextType = box.querySelector('[data-device-type]').value;
      const locationLabel = box.querySelector('[data-device-location]').value.trim();
      if (!confirm(`${device.label || '기기'}를 ${typeInfo(nextType).label} 유형으로 관리할까요? 유형에 따라 원격권한이 자동 축소될 수 있습니다.`)) return;
      save.disabled = true;
      try { await request(`/api/control/devices/${encodeURIComponent(device.id)}/management`, { method:'POST', body:JSON.stringify({ deviceType:nextType, locationLabel, confirmed:true }) }); await loadDevices(); }
      catch (error) { alert(error.message); save.disabled = false; }
    });
    return box;
  }

  function deviceCard(device) {
    const card = document.createElement('article'); card.className = 'ekodi-device-card'; card.dataset.status = device.status; card.dataset.deviceType = device.management?.type || 'pc'; card.dataset.deviceId = device.id;
    const type = typeInfo(device);
    const head = document.createElement('div'); head.className = 'ekodi-device-head';
    const identity = document.createElement('div');
    identity.innerHTML = `<span class="device-platform-mark">${escapeHtml(type.icon || '○')}</span><div><span class="device-type-badge">${escapeHtml(type.label)}</span><strong></strong><small></small></div>`;
    identity.querySelector('strong').textContent = device.label || device.hostname || type.label;
    identity.querySelector('small').textContent = isInventory(device)
      ? `${device.management?.locationLabel || '위치 미지정'} · 관찰 인벤토리`
      : `${device.hostname || 'hostname 미확인'} · ${device.osVersion || device.platform}${device.management?.locationLabel ? ` · ${device.management.locationLabel}` : ''}`;
    const state = document.createElement('span'); state.className = 'device-state'; state.textContent = statusLabel(device.status); head.append(identity, state);

    const meta = document.createElement('div'); meta.className = 'ekodi-device-meta';
    meta.innerHTML = '<span><small>마지막 연결</small><strong></strong></span><span><small>관리모드</small><strong></strong></span><span><small>Agent</small><strong></strong></span><span><small>원격권한</small><strong></strong></span>';
    const values = meta.querySelectorAll('strong');
    values[0].textContent = isInventory(device) ? '어댑터 연결 전' : timeLabel(device.lastSeenAt);
    values[1].textContent = ({managed:'관리',limited:'제한 관리',observe:'관찰'})[device.management?.mode] || device.management?.mode || '관리';
    values[2].textContent = device.agentVersion || '없음';
    values[3].textContent = ({managed:'관리 작업',observe:'관찰 작업',none:'없음'})[device.management?.remoteCommandLevel] || '없음';

    const health = document.createElement('div'); health.innerHTML = healthMarkup(device);
    const performance = windowsPerformancePanel(device);
    const autologon = autologonRoute() ? autologonPanel(device) : null;
    const fileExtensions = fileExtensionsRoute() ? fileExtensionsPanel(device) : null;
    const mainActions = document.createElement('div'); mainActions.className = 'device-ops-grid device-primary-actions';
    mainActions.append(
      makeActionButton(device, 'diagnostics.collect', '전체 진단', 'primary', {}, !capability(device, 'diagnostics')),
      makeActionButton(device, 'network.diagnose', '네트워크 진단', 'ghost', {}, !capability(device, 'networkDiagnostics')),
      makeActionButton(device, 'updates.scan', '업데이트 확인', 'ghost', {}, !capability(device, 'windowsUpdate')),
      makeActionButton(device, 'agent.self_update', 'Agent 업데이트', 'secondary'),
      makeActionButton(device, 'software.localai.install', 'Ollama·Claude 설치', 'secondary', {}, !capability(device, 'localAiInstall')),
      makeActionButton(device, 'software.localai.verify', '로컬 AI 실증', 'primary', {}, !capability(device, 'localAiVerify')),
    );

    const advanced = document.createElement('details'); advanced.className = 'device-details device-advanced-control';
    advanced.open = openRosterAdvanced.has(device.id);
    advanced.addEventListener('toggle', () => {
      if (!advanced.isConnected) return;
      if (advanced.open) openRosterAdvanced.add(device.id); else openRosterAdvanced.delete(device.id);
    });
    advanced.innerHTML = '<summary>세부 관리 · 고급 작업</summary>';
    const advancedBody = document.createElement('div'); advancedBody.className = 'device-advanced-control-body';

    const execution = document.createElement('div'); execution.className = 'device-execution-policy';
    const executionText = document.createElement('div');
    const pcType = device.management?.type === 'pc' && !isInventory(device);
    executionText.innerHTML = `<strong>자동 작업 ${device.execution?.enabled ? '허용됨' : '중지됨'}</strong><small>${pcType ? `그룹 ${escapeHtml(device.execution?.group || 'general')} · 동시 ${Number(device.execution?.maxConcurrency || 1)}개` : '데스크톱 PC가 아닌 기기는 자동 작업배정에서 제외'}</small>`;
    const executionToggle = document.createElement('button'); executionToggle.type = 'button'; executionToggle.className = device.execution?.enabled ? 'secondary' : 'primary'; executionToggle.textContent = device.execution?.enabled ? '자동 작업 OFF' : '자동 작업 ON';
    const autoEligible = pcType && device.settings?.health?.system?.autoExecutionEligible === true && device.settings?.health?.system?.isPortable === false;
    executionToggle.disabled = device.status === 'revoked' || (!device.execution?.enabled && !autoEligible) || !pcType;
    if (!autoEligible) executionToggle.title = pcType ? '노트북·휴대형 기기는 자동 작업 노드에서 제외됩니다.' : '자동 작업은 검증된 데스크톱 PC에만 허용됩니다.';
    executionToggle.addEventListener('click', async () => {
      const enabled = !device.execution?.enabled;
      if (!confirm(`${device.label || device.hostname}의 자동 작업을 ${enabled ? '허용' : '중지'}할까요?`)) return;
      executionToggle.disabled = true;
      try { await request(`/api/control/devices/${encodeURIComponent(device.id)}/execution-policy`, { method:'POST', body:JSON.stringify({ enabled, group:device.execution?.group || 'general', maxConcurrency:device.execution?.maxConcurrency || 1, confirmed:true }) }); await loadDevices(); }
      catch (error) { alert(error.message); executionToggle.disabled = false; }
    });
    execution.append(executionText, executionToggle);

    const advancedActions = document.createElement('div'); advancedActions.className = 'device-ops-grid';
    advancedActions.append(
      makeActionButton(device, 'maintenance.temp_cleanup', '임시파일 정리', 'ghost', {}, !capability(device, 'storageMaintenance')),
      makeActionButton(device, 'updates.install', '업데이트 설치', 'ghost', {}, !capability(device, 'windowsUpdate')),
      makeActionButton(device, 'printers.diagnose', '프린터 진단', 'ghost', {}, !capability(device, 'printerDiagnostics')),
      makeActionButton(device, 'printing.image_preview.status', '인쇄 미리보기 점검', 'ghost', {}, !capability(device, 'imagePrintPreview')),
      makeActionButton(device, 'printing.image_preview.repair', '인쇄 미리보기 복구', 'primary', {}, !capability(device, 'imagePrintPreview')),
      makeActionButton(device, 'printing.image_preview.restore', '인쇄 설정 원상복구', 'secondary', {}, !capability(device, 'imagePrintPreview')),
      makeActionButton(device, 'profile.workstation.apply', 'EKODI 업무환경', 'ghost', {}, !capability(device, 'workstationProfile')),
      makeActionButton(device, 'profile.workstation.restore', '업무환경 복원', 'ghost', {}, !capability(device, 'workstationProfile')),
    );
    const profileTitle = document.createElement('h3'); profileTitle.textContent = '전원 프로필';
    const profiles = document.createElement('div'); profiles.className = 'device-command-grid';
    POWER_COMMANDS.forEach(([command, label, title]) => { const b = makeActionButton(device, command, label, command === 'power.restore' ? 'secondary' : 'ghost'); b.title = b.disabled ? b.title : title; profiles.append(b); });
    const securityTitle = document.createElement('h3'); securityTitle.textContent = '잠금 · Agent';
    const security = document.createElement('div'); security.className = 'device-command-grid security';
    security.append(makeActionButton(device, 'lock.resume_off', '복귀 잠금 해제'), makeActionButton(device, 'lock.resume_on', '복귀 잠금 사용'), makeActionButton(device, 'autologon.open', '자동로그인 관리', 'secondary'), makeActionButton(device, 'agent.self_update', 'Agent 업데이트', 'secondary'), makeActionButton(device, 'computer.browser.canary', 'BG Browser Canary', 'secondary'));
    const history = document.createElement('div'); history.className = 'device-history'; history.innerHTML = `<h3>최근 작업</h3>${latestCommandMarkup(device.recentCommands)}`;
    advancedBody.append(managementPanel(device), execution, remoteComputerPanel(device), diagnosticSummary(device), advancedActions, startupPanel(device), profileTitle, profiles, securityTitle, security, history);
    advanced.append(advancedBody);

    const foot = document.createElement('div'); foot.className = 'device-card-foot';
    const note = document.createElement('p');
    note.textContent = isInventory(device) ? '관찰 인벤토리입니다. 전용 어댑터가 검증되기 전에는 원격 제어나 물리 동작을 실행하지 않습니다.' : device.status === 'online' ? 'Agent가 연결되어 있습니다. 실행 결과는 검증 후 이 화면과 Activity Logs에 남습니다.' : device.status === 'revoked' ? '이 기기의 EKODI 접근 권한이 해제되었습니다.' : '오프라인이면 허용된 작업만 대기열에 보관되고 Agent가 다시 연결된 뒤 처리됩니다.';
    const revoke = document.createElement('button'); revoke.type = 'button'; revoke.className = 'ghost device-revoke'; revoke.textContent = isInventory(device) ? '인벤토리 해제' : '기기 권한 해제'; revoke.disabled = device.status === 'revoked';
    revoke.addEventListener('click', async () => { if (!confirm(`${device.label || type.label}의 EKODI ${isInventory(device) ? '인벤토리 등록' : 'Device Agent 권한'}을 해제할까요?`)) return; try { await request(`/api/control/devices/${encodeURIComponent(device.id)}/revoke`, { method:'POST' }); await loadDevices(); } catch (error) { alert(error.message); } });
    foot.append(note, revoke);

    const posStatus = posAgentStatus(device);
    if (posStatus) {
      values[3].textContent = '상태 보고 전용';
      card.append(head, meta, posAgentSummary(device, posStatus), foot);
    } else if (fileExtensionsRoute() && fileExtensions) {
      card.append(head, meta, fileExtensions);
    } else if (autologonRoute() && autologon) {
      card.append(head, meta, autologon);
    } else if (windowsPerformanceRoute() && performance) {
      // Keep the dedicated screen focused on diagnosis and proof. Full controls
      // are one click away in the existing device-management screen.
      card.append(head, meta, performance, foot);
    } else card.append(head, meta, health.firstElementChild, recommendationPanel(device), ...(performance ? [performance] : []), mainActions, ...(device.management?.type === 'pc' && !isInventory(device) && device.status !== 'revoked' ? [externalAuthPanel(device)] : []), advanced, foot);
    const proofCommand = latestCommandByType(device, 'software.localai.verify');
    const proof = proofCommand?.result?.localAiProof || device.diagnostics?.localAiProof;
    if (proof) {
      const summary = document.createElement('div');
      summary.className = 'device-remote-summary-card';
      summary.innerHTML = `<small>로컬 AI 실증 · ${timeLabel(proof.checkedAt || proofCommand?.completedAt || proofCommand?.issuedAt)}</small><strong>Ollama ${escapeHtml(proof.ollamaApi || '미확인')} · 추론 ${escapeHtml(proof.inference || '미확인')}</strong><span>모델 ${escapeHtml(proof.selectedModel || '없음')} · Claude CLI ${escapeHtml(proof.claudeCli || '미확인')} · Claude 계정 인증은 사용자 세션에서 별도 확인</span>`;
      mainActions.after(summary);
    }
    return card;
  }

  function renderJobs(jobs = []) {
    const list = document.querySelector('#deviceJobList');
    const queued = document.querySelector('#deviceMetricQueued');
    if (queued) queued.textContent = String(jobs.filter(job => ['queued','assigned'].includes(job.status)).length);
    if (!list) return;
    list.textContent = '';
    if (!jobs.length) { list.innerHTML = '<p class="device-command-empty">아직 자동 배정 작업이 없습니다.</p>'; return; }
    jobs.slice(0, 12).forEach(job => { const row = document.createElement('div'); row.className = 'device-job-row'; row.dataset.status = job.status; row.innerHTML = `<div><strong>${escapeHtml(commandLabel(job.type))}</strong><small>${escapeHtml(job.targetGroup)} 그룹 · 우선순위 ${Number(job.priority)} · 시도 ${Number(job.attempts)}</small></div><span>${escapeHtml(commandStatus(job.status))}</span><time>${escapeHtml(timeLabel(job.completedAt || job.assignedAt || job.requestedAt))}</time>`; list.append(row); });
  }

  async function createAutoJob(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const type = form.elements.type.value, targetGroup = form.elements.targetGroup.value.trim() || 'general', priority = Number(form.elements.priority.value) || 50;
    const confirmed = Boolean(CONFIRM_MESSAGES[type]) ? confirm(CONFIRM_MESSAGES[type]) : true;
    if (!confirmed) return;
    const submit = form.querySelector('button[type="submit"]'); submit.disabled = true;
    try { await request('/api/control/devices/jobs', { method:'POST', body:JSON.stringify({ type, targetGroup, priority, confirmed }) }); await loadDevices(); }
    catch (error) { alert(error.message); } finally { submit.disabled = false; }
  }

  // Presentation-only grouping: identical hostnames are NOT proof of shared hardware identity.
  // Every original record and its deviceId remain reachable; no server mutation or token merger.
  function rosterGroupKey(device) {
    const id = String(device?.id || '').trim();
    const type = String(device?.management?.type || 'pc').trim().toLowerCase();
    const host = String(device?.hostname || '').trim().toLowerCase();
    const platform = String(device?.platform || '').trim().toLowerCase();
    if (platform !== 'windows' || !host || ['unknown', 'localhost', 'windows', 'pc', 'n/a', '-'].includes(host)) {
      return 'id:' + id;
    }
    return 'host:windows:' + type + ':' + host;
  }

  function rosterRecordRank(device) {
    return ({ online:0, stale:1, enrolled:2, offline:3, inventory:4, revoked:5 })[device.status] ?? 4;
  }

  function compareRosterRecords(a, b) {
    const rank = rosterRecordRank(a) - rosterRecordRank(b);
    if (rank) return rank;
    const seen = (Date.parse(b.lastSeenAt || b.enrolledAt || '') || 0) - (Date.parse(a.lastSeenAt || a.enrolledAt || '') || 0);
    if (seen) return seen;
    return String(a.id || '').localeCompare(String(b.id || ''));
  }

  function groupRosterDevices(devices) {
    const groups = new Map();
    const seenIds = new Set();
    for (const device of (Array.isArray(devices) ? devices : [])) {
      const id = String(device?.id || '').trim();
      if (!id || seenIds.has(id)) continue;
      seenIds.add(id);
      const key = rosterGroupKey(device);
      if (!groups.has(key)) groups.set(key, { key, records:[] });
      groups.get(key).records.push(device);
    }
    return Array.from(groups.values()).map(group => {
      group.records.sort(compareRosterRecords);
      const active = group.records.filter(device => device.status !== 'revoked');
      group.retired = active.length === 0;
      group.primary = active[0] || group.records[0];
      group.activeCount = active.length;
      return group;
    }).sort((a, b) => compareRosterRecords(a.primary, b.primary) || a.key.localeCompare(b.key, 'ko'));
  }

  function hasRosterHealthScore(device) {
    const score = device.health?.score;
    return score !== null && score !== undefined && score !== '' && Number.isFinite(Number(score));
  }

  function rosterNeedsAttention(device) {
    return ['stale', 'offline'].includes(device.status)
      || (device.status === 'online' && hasRosterHealthScore(device) && Number(device.health.score) < 75);
  }

  function createRosterGroup(group) {
    const primary = group.primary;
    const type = typeInfo(primary);
    const wrapper = document.createElement('details');
    wrapper.className = 'device-roster-group';
    wrapper.dataset.rosterKey = group.key;
    wrapper.dataset.status = primary.status;
    wrapper.open = windowsPerformanceRoute() || autologonRoute() || fileExtensionsRoute() || openRosterGroups.has(group.key);
    const heading = document.createElement('summary');
    heading.className = 'device-roster-summary';
    const name = document.createElement('span'); name.className = 'device-roster-name';
    const title = document.createElement('strong'); title.textContent = primary.label || primary.hostname || type.label;
    const host = document.createElement('small');
    host.textContent = [type.label, primary.hostname && primary.hostname !== primary.label ? primary.hostname : '', primary.management?.locationLabel || ''].filter(Boolean).join(' · ');
    name.append(title, host);
    const status = document.createElement('span'); status.className = 'device-roster-state'; status.textContent = statusLabel(primary.status);
    const seen = document.createElement('time'); seen.className = 'device-roster-seen';
    seen.textContent = primary.status === 'inventory' ? '관찰 등록' : '최근 연결 ' + timeLabel(primary.lastSeenAt);
    if (primary.lastSeenAt) seen.dateTime = primary.lastSeenAt;
    const registrations = document.createElement('span'); registrations.className = 'device-roster-count';
    registrations.textContent = group.records.length > 1 ? '동일 이름 기록 ' + group.records.length + '건' : '등록 1건';
    heading.append(name, status, seen, registrations);
    const body = document.createElement('div'); body.className = 'device-roster-body';

    function populateBody() {
      if (body.childNodes.length) return;
      if (group.records.length > 1) {
        const hint = document.createElement('p'); hint.className = 'device-roster-hint';
        hint.textContent = '컴퓨터명이 같은 등록 기록을 한곳에 모았습니다. 실제 같은 PC인지 확인 전까지 기기 ID·권한은 각각 유지하며 자동 삭제하지 않습니다.';
        body.append(hint);
      }
      for (const [index, device] of group.records.entries()) {
        const row = document.createElement('details'); row.className = 'device-roster-record';
        row.dataset.deviceId = device.id;
        row.open = openRosterRecords.has(device.id) || (index === 0 && !closedRosterRecords.has(device.id));
        const recordSummary = document.createElement('summary');
        const date = device.lastSeenAt || device.enrolledAt;
        const statusText = statusLabel(device.status);
        recordSummary.textContent = [device.label || device.hostname || typeInfo(device).label, statusText, 'ID …' + String(device.id).slice(-8), date ? timeLabel(date) : '연결 정보 없음'].join(' · ');
        const recordBody = document.createElement('div'); recordBody.className = 'device-roster-record-body';
        function populateRecord() { if (!recordBody.childNodes.length) recordBody.append(deviceCard(device)); }
        if (row.open) populateRecord();
        row.addEventListener('toggle', () => {
          if (!row.isConnected) return;
          if (row.open) {
            openRosterRecords.add(device.id); closedRosterRecords.delete(device.id);
            populateRecord();
          } else {
            openRosterRecords.delete(device.id); closedRosterRecords.add(device.id);
            recordBody.replaceChildren();
          }
        });
        row.append(recordSummary, recordBody);
        body.append(row);
      }
    }
    if (wrapper.open) populateBody();
    wrapper.addEventListener('toggle', () => {
      if (!wrapper.isConnected) return;
      if (wrapper.open) { openRosterGroups.add(group.key); populateBody(); }
      else { openRosterGroups.delete(group.key); body.replaceChildren(); }
    });
    wrapper.append(heading, body);
    return wrapper;
  }

  function renderTypeFilters(devices) {
    const host = document.querySelector('#deviceTypeFilters');
    if (!host) return;
    if (windowsPerformanceRoute() || autologonRoute() || fileExtensionsRoute()) {
      host.replaceChildren();
      return;
    }
    const groups = groupRosterDevices(devices).filter(group => showRetiredGroups || !group.retired);
    const counts = groups.reduce((map, group) => {
      const type = group.primary.management?.type || 'pc';
      map[type] = (map[type] || 0) + 1;
      return map;
    }, {});
    host.innerHTML = [{id:'all',label:'전체',icon:'◉'}, ...deviceCatalog].map(item => {
      const count = item.id === 'all' ? groups.length : (counts[item.id] || 0);
      return `<button type="button" class="device-type-filter${activeType === item.id ? ' active' : ''}" data-type-filter="${escapeHtml(item.id)}" aria-pressed="${activeType === item.id}"><span>${escapeHtml(item.icon || '○')}</span><strong>${escapeHtml(item.label)}</strong><small>${count}</small></button>`;
    }).join('');
    host.querySelectorAll('[data-type-filter]').forEach(button => button.addEventListener('click', () => {
      activeType = button.dataset.typeFilter || 'all';
      renderDevices(currentDevices);
    }));
  }

  function renderAttentionSummary(groups) {
    const host = document.querySelector('#deviceAttentionSummary');
    if (!host) return;
    const issues = groups.filter(group => rosterNeedsAttention(group.primary));
    host.dataset.state = issues.length ? 'attention' : 'good';
    if (!groups.length) {
      host.innerHTML = '<div><strong>관리 중인 기기가 없습니다.</strong><span>“이 PC 연결”로 기기를 등록하세요. 해제된 기록은 별도로 확인할 수 있습니다.</span></div>';
      return;
    }
    if (!issues.length) {
      host.innerHTML = '<div><strong>현재 확인이 필요한 기기가 없습니다.</strong><span>기기별 최근 연결과 상태는 아래 목록에서 확인하세요.</span></div>';
      return;
    }
    const visible = issues.slice(0, 4).map(group => {
      const device = group.primary;
      const score = device.status === 'online' && hasRosterHealthScore(device) ? ' · 건강 ' + Math.round(Number(device.health.score)) + '점' : '';
      return `<button type="button" data-roster-focus="${escapeHtml(group.key)}"><strong>${escapeHtml(device.label || device.hostname || typeInfo(device).label)}</strong><span>${escapeHtml(statusLabel(device.status))}${escapeHtml(score)}</span></button>`;
    }).join('');
    host.innerHTML = `<div><strong>확인 필요 ${issues.length}개 그룹</strong><span>응답 지연·오프라인·건강점수 75점 미만 기기를 우선 표시합니다.</span></div><div class="device-attention-items">${visible}</div>`;
    host.querySelectorAll('[data-roster-focus]').forEach(button => button.addEventListener('click', () => {
      const key = button.dataset.rosterFocus || '';
      activeType = 'all'; rosterStatus = 'all'; rosterSearch = '';
      const search = document.querySelector('#deviceRosterSearch'); if (search) search.value = '';
      const select = document.querySelector('#deviceRosterStatus'); if (select) select.value = 'all';
      openRosterGroups.add(key);
      renderDevices(currentDevices);
      const target = Array.from(document.querySelectorAll('[data-roster-key]')).find(element => element.dataset.rosterKey === key);
      target?.scrollIntoView({ behavior:'smooth', block:'center' });
      target?.classList.add('is-focused');
      window.setTimeout(() => target?.classList.remove('is-focused'), 1600);
    }));
  }

  function renderDevices(devices) {
    currentDevices = Array.isArray(devices) ? devices : [];
    const list = document.querySelector('#ekodiDeviceList');
    if (!list) return;
    const grouped = groupRosterDevices(currentDevices);
    // A Windows-only deep link must not show POS/Kiosk or count them in its summary.
    const performanceMode = windowsPerformanceRoute();
    const focusedPcMode = performanceMode || autologonRoute() || fileExtensionsRoute();
    const current = grouped.filter(group => !group.retired && (!focusedPcMode
      || (group.primary.management?.type === 'pc' && !isInventory(group.primary) && group.primary.capabilities?.posAgent !== true)));
    const counted = focusedPcMode ? current : showRetiredGroups ? grouped : current;
    const onlineGroups = current.filter(group => group.primary.status === 'online');
    const attentionGroups = current.filter(group => rosterNeedsAttention(group.primary));
    const scored = onlineGroups.filter(group => hasRosterHealthScore(group.primary));
    const total = document.querySelector('#deviceMetricTotal');
    const online = document.querySelector('#deviceMetricOnline');
    const issues = document.querySelector('#deviceMetricIssues');
    const avgHealth = document.querySelector('#deviceMetricHealth');
    if (total) total.textContent = String(current.length);
    if (online) online.textContent = String(onlineGroups.length);
    if (issues) issues.textContent = String(attentionGroups.length);
    if (avgHealth) avgHealth.textContent = scored.length
      ? String(Math.round(scored.reduce((sum, group) => sum + Number(group.primary.health.score), 0) / scored.length)) : '—';
    const duplicates = grouped.filter(group => group.records.length > 1).length;
    const registrations = grouped.reduce((sum, group) => sum + group.records.length, 0);
    const statusSummary = document.querySelector('#deviceStatusSummary');
    if (statusSummary) statusSummary.textContent = `관리 목록 ${current.length}개 · 등록기록 ${registrations}건${duplicates ? ' · 같은 이름 그룹 ' + duplicates : ''}`;
    renderAttentionSummary(current);
    renderTypeFilters(currentDevices);
    const query = rosterSearch.trim().toLocaleLowerCase();
    const visible = counted.filter(group => {
      const device = group.primary;
      if (focusedPcMode && (device.management?.type !== 'pc' || isInventory(device) || device.capabilities?.posAgent === true)) return false;
      if (activeType !== 'all' && (device.management?.type || 'pc') !== activeType) return false;
      if (rosterStatus === 'online' && device.status !== 'online') return false;
      if (rosterStatus === 'attention' && !rosterNeedsAttention(device)) return false;
      if (rosterStatus === 'offline' && !['stale', 'offline', 'enrolled'].includes(device.status)) return false;
      if (!query) return true;
      return group.records.some(item => [item.label, item.hostname, item.management?.locationLabel, item.osVersion, item.id]
        .some(value => String(value || '').toLocaleLowerCase().includes(query)));
    });
    const overview = document.querySelector('#deviceRosterOverview');
    if (overview) overview.textContent = `표시 ${visible.length}개 / ${counted.length}개 · 원본 등록기록 ${registrations}건${duplicates ? ' · 같은 이름 ' + duplicates + '개 그룹' : ''}`;
    // Avoid discarding inputs while an operator is changing a per-device management field.
    if (list.contains(document.activeElement) && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    list.replaceChildren();
    if (!visible.length) {
      const empty = document.createElement('div'); empty.className = 'device-empty';
      empty.innerHTML = '<strong>조건에 맞는 등록 기기가 없습니다.</strong><p>검색·상태·유형 필터를 바꾸거나 해제된 기록 표시를 확인하세요.</p>';
      list.append(empty); return;
    }
    visible.forEach(group => list.append(createRosterGroup(group)));
  }

  async function loadDevices() {
    const list = document.querySelector('#ekodiDeviceList');
    if (!list || !sessionStorage.getItem(TOKEN_KEY)) return;
    try {
      const data = await request('/api/control/devices');
      if (Array.isArray(data.catalog) && data.catalog.length) deviceCatalog = data.catalog;
      renderDevices(data.devices || []); renderJobs(data.jobs || []);
      window.dispatchEvent(new CustomEvent('ekodi-device-control-data', { detail:{ devices:data.devices || [], jobs:data.jobs || [], generatedAt:data.generatedAt } }));
      const stamp = document.querySelector('#deviceGeneratedAt'); if (stamp) stamp.textContent = `최근 갱신 ${timeLabel(data.generatedAt)}`;
    } catch (error) { list.innerHTML = '<div class="device-empty error"><strong>Device Control API를 불러오지 못했습니다.</strong><p></p></div>'; list.querySelector('p').textContent = error.message; }
  }

  async function createEnrollment() {
    const button = document.querySelector('#createDeviceEnrollment'), result = document.querySelector('#deviceEnrollmentResult'), typeSelect = document.querySelector('#deviceEnrollmentType'), labelInput = document.querySelector('#deviceEnrollmentLabel'), locationInput = document.querySelector('#deviceEnrollmentLocation');
    if (!button || !result) return;
    const deviceType = typeSelect?.value || 'pc';
    button.disabled = true; button.textContent = '연결 준비 중…';
    try {
      const data = await request('/api/control/devices/enrollment', { method:'POST', body:JSON.stringify({ deviceType, label:labelInput?.value.trim() || typeInfo(deviceType).label, locationLabel:locationInput?.value.trim() || '' }) });
      const command = `$p="$env:TEMP\\ekodi-device-agent.ps1"; Invoke-WebRequest -UseBasicParsing "${WINDOWS_AGENT_URL}" -OutFile $p; powershell -NoProfile -ExecutionPolicy Bypass -File $p -Install -EnrollmentCode "${data.enrollmentCode}" -ApiBase "${API_BASE}"`;
      currentEnrollmentUrl = data.protocolUrl || `ekodi-device://enroll?code=${encodeURIComponent(data.enrollmentCode)}`;
      currentEnrollmentInstaller = buildEnrollmentInstaller(data.enrollmentCode);
      result.hidden = false;
      result.querySelector('[data-enrollment-code]').textContent = data.enrollmentCode;
      result.querySelector('[data-enrollment-expiry]').textContent = `${typeInfo(deviceType).label} · ${timeLabel(data.expiresAt)}까지 사용할 수 있습니다.`;
      result.querySelector('[data-install-command]').textContent = command;
      result.dataset.installCommand = command;
      downloadEnrollmentInstaller();
    } catch (error) { alert(error.message); }
    finally { button.disabled = false; button.textContent = '이 PC 연결'; }
  }

  async function createInventory(event) {
    event.preventDefault();
    const form = event.currentTarget, submit = form.querySelector('button[type="submit"]');
    const payload = { deviceType:form.elements.deviceType.value, label:form.elements.label.value.trim(), locationLabel:form.elements.locationLabel.value.trim(), notes:form.elements.notes.value.trim() };
    submit.disabled = true;
    try { await request('/api/control/devices/inventory', { method:'POST', body:JSON.stringify(payload) }); form.reset(); await loadDevices(); }
    catch (error) { alert(error.message); } finally { submit.disabled = false; }
  }

  function installPanel() {
    const nav = document.querySelector('.sidebar nav'), content = document.querySelector('.content');
    if (!nav || !content || document.querySelector('#deviceControlPanel')) return;
    const button = document.createElement('button'); button.type = 'button'; button.className = 'nav'; button.dataset.deviceControlNav = 'true'; button.append(document.createTextNode('⌁ '));
    const label = document.createElement('span'); label.textContent = '로컬컴퓨터·기기'; button.append(label);
    const workspace = nav.querySelector('[data-section="workspace"]'); if (workspace) workspace.insertAdjacentElement('afterend', button); else nav.append(button);

    const panel = document.createElement('section'); panel.id = 'deviceControlPanel'; panel.className = 'section ekodi-device-panel hidden-panel'; panel.dataset.panel = 'devices';
    panel.innerHTML = `
      <div class="device-panel-head">
        <div><p class="kicker">REMOTE WORK & DEVICE MANAGEMENT · LOCAL COMPUTERS · DEVICES</p><h2>${fileExtensionsRoute() ? 'Windows 파일 확장자 표시' : autologonRoute() ? 'PC 자동 로그인' : windowsPerformanceRoute() ? 'Windows 성능 관리' : '로컬컴퓨터·기기'}</h2><p>${fileExtensionsRoute() ? '온라인 Windows PC의 파일 확장자 표시 상태를 확인하고, 승인 후 표시하거나 원래 설정으로 복원합니다.' : autologonRoute() ? '연결된 Windows PC에서 Microsoft Autologon 창을 필요할 때만 엽니다. 설정 변경과 암호 입력은 해당 PC에서 직접 합니다.' : windowsPerformanceRoute() ? '등록된 PC만 표시합니다. 실제 Agent 실측값과 허용된 진단·시작프로그램·업데이트·안전 정리의 실행 영수증을 확인합니다.' : '현재 연결 상태와 이용현황을 먼저 보고, 문제가 있는 기기만 빠르게 찾아 조치합니다. 원격 작업·연결·자동작업·고급 설정은 필요할 때 펼쳐 사용합니다.'}</p></div>
        <div class="device-head-actions"><span id="deviceGeneratedAt">연결 상태 확인 전</span><button type="button" class="secondary" id="refreshDevices">↻ 새로고침</button></div>
      </div>
      <div class="device-performance-entry" aria-label="Windows 성능 관리 전용 링크">
        <div><strong>Windows 성능 관리 전용</strong><p>안전한 진단과 실행 영수증을 기존 EKODI Device Agent로 통합합니다. 설치 없는 브라우저 직접 제어는 허용하지 않습니다.</p></div>
        <a class="button secondary" href="${windowsPerformanceRoute() ? '/admin/ops/devices' : WINDOWS_PERFORMANCE_URL}">${windowsPerformanceRoute() ? '전체 기기로 돌아가기' : 'Windows 성능 전용 화면'}</a>
      </div>
      <div class="device-performance-entry device-file-extensions-entry" aria-label="Windows 파일 확장자 표시">
        <div><strong>파일 확장자 표시</strong><p>실행 인프라에서 연결된 Windows PC의 확장자 표시를 확인·적용·복원합니다. EKODI Agent가 직접 검증합니다.</p></div>
        <a class="button secondary" href="${fileExtensionsRoute() ? '/admin/ops/devices' : FILE_EXTENSIONS_URL}">${fileExtensionsRoute() ? '전체 기기로 돌아가기' : '파일 확장자 설정'}</a>
      </div>
      <div class="device-performance-entry device-autologon-entry" aria-label="PC 자동 로그인 도구">
        <div><strong>PC 자동 로그인</strong><p>필요할 때 PC에서 Microsoft 설정 창을 엽니다. 온라인 관리형 PC만 실행 가능하며 비밀번호는 서버로 전송하지 않습니다.</p></div>
        <a class="button secondary" href="${autologonRoute() ? '/admin/ops/devices' : AUTOLOGON_URL}">${autologonRoute() ? '전체 기기로 돌아가기' : 'PC 자동 로그인 관리'}</a>
      </div>
      <details class="device-status-tools" open>
        <summary><strong>연결된 기기 · 상태 보기</strong><span id="deviceStatusSummary">상태 확인 중</span></summary>
        <div class="device-metrics" aria-label="기기 핵심 현황">
          <article><small>관리 목록</small><strong id="deviceMetricTotal">—</strong><span>같은 컴퓨터명 묶음</span></article>
          <article><small>현재 온라인</small><strong id="deviceMetricOnline">—</strong><span>목록별 최신 Agent</span></article>
          <article><small>확인 필요</small><strong id="deviceMetricIssues">—</strong><span>응답 지연·건강 저하</span></article>
          <article><small>평균 건강점수</small><strong id="deviceMetricHealth">—</strong><span>현재 온라인·진단 가능 기기 기준</span></article>
          <article><small>배정 대기</small><strong id="deviceMetricQueued">—</strong><span>자동 작업 큐</span></article>
        </div>
        <div class="device-attention-summary" id="deviceAttentionSummary" data-state="good"><div><strong>기기 상태를 확인하는 중입니다.</strong><span>문제가 있는 기기를 우선 표시합니다.</span></div></div>
        <div class="device-roster-toolbar" role="group" aria-label="등록 기기 목록 검색 및 필터">
          <label class="device-roster-search-label"><span>기기 검색</span><input id="deviceRosterSearch" type="search" placeholder="컴퓨터명 · 위치 · 기기 ID" autocomplete="off"></label>
          <label class="device-roster-status-label"><span>연결 상태</span><select id="deviceRosterStatus"><option value="all">전체 상태</option><option value="online">온라인</option><option value="attention">확인 필요</option><option value="offline">오프라인·지연</option></select></label>
          <label class="device-roster-retired-label"><input id="deviceRosterShowRetired" type="checkbox"><span>해제된 기기 기록 포함</span></label>
        </div>
        <p class="device-roster-overview" id="deviceRosterOverview" aria-live="polite">등록 기록을 불러오는 중입니다.</p>
        <div class="device-type-filters" id="deviceTypeFilters" aria-label="기기 유형 필터"></div>
        <div class="ekodi-device-list" id="ekodiDeviceList"><div class="device-empty"><p>기기 목록을 불러오는 중입니다.</p></div></div>
      </details>
      <details class="device-setup-tools" open>
        <summary><strong>PC 연결 · 설정</strong><span>처음에는 “이 PC 연결”만 누르면 됩니다.</span></summary>
        <div class="device-setup-tools-body">
          <section class="device-enrollment-box device-enrollment-agent device-quick-connect">
            <div>
              <p class="kicker">ONE CLICK CONNECT</p>
              <h3>이 PC를 EKODI에 연결</h3>
              <p>처음 연결은 이 버튼만 사용합니다. 다운로드한 연결파일 하나만 실행하고, Windows 관리자 승인창이 뜨면 허용하세요.</p>
              <details class="device-advanced-install">
                <summary>다른 기기 유형 · 이름 · 위치 지정</summary>
                <div class="device-onboarding-fields">
                  <label>유형<select id="deviceEnrollmentType"><option value="pc">PC</option><option value="pos">POS</option><option value="kiosk">키오스크</option><option value="tablet">태블릿</option></select></label>
                  <label>표시 이름<input id="deviceEnrollmentLabel" maxlength="80" placeholder="비우면 PC로 자동 등록"></label>
                  <label>위치<input id="deviceEnrollmentLocation" maxlength="120" placeholder="선택사항"></label>
                </div>
              </details>
            </div>
            <button type="button" class="primary" id="createDeviceEnrollment">이 PC 연결</button>
          </section>
          <div class="device-enrollment-result" id="deviceEnrollmentResult" hidden>
            <div><strong>연결 준비가 됐습니다.</strong><span data-enrollment-expiry></span></div>
            <p><b>다운로드된 “EKODI_PC_연결.cmd” 파일 하나만 실행하세요. 다른 EKODI 설치 창이 열려 있으면 먼저 완료하거나 닫고 Windows 승인창에서 “예”를 누르세요.</b> 등록·Agent 실행·heartbeat 확인까지 자동으로 진행됩니다.</p>
            <div class="device-pair-actions"><button type="button" class="primary" id="downloadDeviceEnrollment">연결파일 다시 받기</button></div>
            <details class="device-advanced-install">
              <summary>연결 문제 해결</summary>
              <p>연결 프로그램을 동시에 여러 개 실행하지 마세요. 기존 설치를 모두 종료한 후, 원클릭 프로토콜이 필요한 경우에만 아래 보조 설치를 별도로 수행합니다. 접근 거부가 나타나면 Windows 보안/앱 제어 차단 기록과 EKB/EKA 단계를 확인하세요.</p>
              <div class="device-pair-actions"><a class="button secondary" href="${BOOTSTRAP_URL}" download="EKODI_Device_연결프로그램.cmd">연결 프로그램 설치</a></div>
              <small>1회용 등록 코드</small><strong data-enrollment-code></strong>
              <code data-install-command></code><button type="button" class="secondary" id="copyDeviceInstallCommand">설치 명령 복사</button>
            </details>
          </div>
          <details class="device-advanced-install">
            <summary>고급 운영 설정</summary>
            <section class="device-job-console">
              <div><p class="kicker">HYBRID EXECUTION QUEUE</p><h3>자동 작업 배정</h3><p>검증된 비휴대형 데스크톱 PC만 자동 작업 후보가 됩니다.</p></div>
              <form id="deviceJobForm"><label>작업<select name="type"><option value="diagnostics.collect">전체 진단</option><option value="network.diagnose">네트워크 진단</option><option value="updates.scan">업데이트 확인</option><option value="maintenance.temp_cleanup">임시파일 정리</option></select></label><label>기기 그룹<input name="targetGroup" value="general" pattern="[a-z0-9][a-z0-9_-]{0,59}" required></label><label>우선순위<input name="priority" type="number" min="1" max="100" value="50"></label><button type="submit" class="primary">작업 등록</button></form>
              <div id="deviceJobList" class="device-job-list"><p class="device-command-empty">작업 큐를 불러오는 중입니다.</p></div>
            </section>
            <form class="device-enrollment-box device-inventory-box" id="deviceInventoryForm"><div><p class="kicker">OBSERVE FIRST</p><h3>관찰 인벤토리 등록</h3><p>Agent가 없는 센서·로봇 등을 관찰 자산으로만 등록합니다. 등록만으로 원격제어 권한이 생기지 않습니다.</p><div class="device-onboarding-fields"><label>유형<select name="deviceType"><option value="sensor">센서</option><option value="robot">서비스로봇</option><option value="pos">POS</option><option value="kiosk">키오스크</option><option value="tablet">태블릿</option><option value="other">기타</option></select></label><label>표시 이름<input name="label" maxlength="80" required placeholder="예: 전력계 1번"></label><label>위치<input name="locationLabel" maxlength="120" placeholder="선택사항"></label><label>메모<input name="notes" maxlength="500" placeholder="모델/용도 등"></label></div></div><button type="submit" class="secondary">관찰 등록</button></form>
          </details></div>
          <div class="device-security-note"><strong>권한 경계</strong><p>관찰 → 유형정책 → 진단 → 관리자 승인 → 허용 작업 실행 → 결과 검증 → 감사기록 순서로 동작합니다. 물리 동작이 가능한 기기는 전용 안전 어댑터 없이는 실행권한을 받지 않습니다.</p></div>
        </div>
      </details>
      `;
    const quickSetup = panel.querySelector('.device-setup-tools');
    const statusTools = panel.querySelector('.device-status-tools');
    if (quickSetup && statusTools) statusTools.before(quickSetup);
    if (windowsPerformanceRoute() || autologonRoute() || fileExtensionsRoute()) {
      if (windowsPerformanceRoute()) panel.dataset.windowsPerformanceMode = 'true';
      if (quickSetup) quickSetup.open = false;
      if (statusTools) statusTools.open = true;
    }
        content.append(panel);
    const demandLoader=globalThis.EKODIAdminDemand;
    const loadTapoScript=demandLoader?.loadScript||demandLoader?.loadJs;
    if(typeof loadTapoScript==='function') Promise.resolve(loadTapoScript.call(demandLoader,'tapo-device-admin.js')).catch(error=>console.warn('[EKODI Tapo Admin]',error.message));

    button.addEventListener('click', showDevices);
    panel.querySelector('#refreshDevices').addEventListener('click', loadDevices);
    panel.querySelector('#deviceRosterSearch').addEventListener('input', event => { rosterSearch = event.currentTarget.value; renderDevices(currentDevices); });
    panel.querySelector('#deviceRosterStatus').addEventListener('change', event => { rosterStatus = event.currentTarget.value; renderDevices(currentDevices); });
    panel.querySelector('#deviceRosterShowRetired').addEventListener('change', event => { showRetiredGroups = event.currentTarget.checked; renderDevices(currentDevices); });
    panel.querySelector('#deviceJobForm').addEventListener('submit', createAutoJob);
    panel.querySelector('#createDeviceEnrollment').addEventListener('click', createEnrollment);
    panel.querySelector('#deviceInventoryForm').addEventListener('submit', createInventory);
    panel.querySelector('#downloadDeviceEnrollment').addEventListener('click', downloadEnrollmentInstaller);
    panel.querySelector('#copyDeviceInstallCommand').addEventListener('click', async event => {
      const command = panel.querySelector('#deviceEnrollmentResult').dataset.installCommand || '';
      if (!command) return;
      try { await navigator.clipboard.writeText(command); event.currentTarget.textContent = '복사했습니다 ✓'; setTimeout(() => { event.currentTarget.textContent = '설치 명령 복사'; }, 1500); }
      catch { event.currentTarget.textContent = '코드를 직접 선택해 복사하세요'; }
    });

    if (location.hash === '#devices' || windowsPerformanceRoute() || autologonRoute() || fileExtensionsRoute()) showDevices();
    window.addEventListener('hashchange', () => { if (location.hash === '#devices') showDevices(); });
    timer = window.setInterval(() => { if (!panel.classList.contains('hidden-panel')) loadDevices(); }, 10000);
  }

  installPanel();
  window.addEventListener('ekodi-admin-ready', installPanel, { once: true });
  window.addEventListener('beforeunload', () => { if (timer) clearInterval(timer); });
})();
