# EKODI 계정금고 자동 로그인 확장 프로그램 (PERSONAL-CREDENTIAL-VAULT-001 stage 3)

- 확장 ID는 `manifest.json`의 `key`로 고정됩니다: `paklchpkapfiaanegpmnnaglfnkmbjlm`.
- 설치(크롬·엣지): `chrome://extensions` 또는 `edge://extensions` → 개발자 모드 → '압축해제된 확장 프로그램 로드' → 이 폴더를 선택합니다.
- 연결: https://ekodi.kr/my/security/vault/connect/ 를 열면 지금 로그인 상태(1시간 이내 만료)만 확장 프로그램 메모리(`storage.session`)로 전달됩니다.
- 사용: 로그인할 사이트에서 확장 아이콘을 누르고 계정을 고르면, 아이디·비밀번호를 채우고 로그인 버튼을 누릅니다.
- 보안
  - 비밀번호는 확장 프로그램에 저장되지 않고, 누를 때마다 금고에서 받아 바로 입력합니다.
  - 금고의 '보기'와 같은 규칙으로, 5분 안에 다시 로그인한 상태여야 합니다.
  - 현재 탭의 주소와 같은 사이트(또는 그 하위 주소)로 저장된 계정만 보여 줍니다.
  - AI·MCP·에코디 백그라운드 브라우저는 이 확장 프로그램을 쓸 수 없습니다.
