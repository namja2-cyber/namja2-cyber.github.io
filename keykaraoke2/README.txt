키골라 2 — 내장 창 재생 버전 (https://namja2-cyber.github.io/keykaraoke2/)

곡 제목 또는 가수 이름을 입력하고 원곡 키·남자키·여자키 중 하나를 누르면,
YouTube Data API v3로 검색한 결과의 1등 영상이 화면 안 영상 창(16:9)에서 바로 열립니다.
마음에 들지 않으면 아래 '검색 결과' 후보(최대 5개)를 눌러 같은 창에서 바꿔 재생할 수 있고,
최근에 누른 곡(검색어 + 키, 최대 20건)은 '최근 곡'에 남아 터치 한 번으로 다시 찾습니다.

API 키 안내
- YouTube Data API v3 키는 코드에 들어 있지 않습니다. 사용자가 맨 아래 'API 키 설정'에서
  입력한 키가 이 기기 브라우저의 localStorage(keykaraoke2:apiKey:v1)에만 저장됩니다.
- 키는 서버나 깃허브로 전송되지 않고, 검색할 때 구글 YouTube API(googleapis.com)로만 전달됩니다.
- 키가 없거나 할당량 초과(403 quotaExceeded)·잘못된 키(400/403)일 때는 안내와 함께
  'YouTube 검색으로 열기' 버튼으로 유튜브 검색 결과를 새 창에서 열 수 있습니다.
- 최근 곡은 localStorage(keykaraoke2:recent:v1)에 저장되며 '기록 지우기'로 삭제합니다.

발급 순서 (3줄)
1. Google Cloud Console(https://console.cloud.google.com/)에서 새 프로젝트를 만듭니다.
2. 'API 및 서비스 → 라이브러리'에서 YouTube Data API v3를 찾아 '사용 설정'을 누릅니다.
3. '사용자 인증 정보 → 사용자 인증 정보 만들기 → API 키'로 만든 키를 'API 키 설정'에 붙여 넣습니다.

앱은 음정을 직접 변경하거나 YouTube 광고를 차단하지 않습니다.
