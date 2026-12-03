# 생활의 단편 — namja2-cyber.github.io

2002년부터 이어 온 남자2의 낙서장. **https://namja2-cyber.github.io**

이 저장소는 이제 **글 데이터에서 홈페이지를 짓는** 구조입니다.
글을 고치거나 새로 쓰면 GitHub Actions 가 HTML 전체(대문·게시판·글·전체 글·찾기)를 다시 지어
GitHub Pages 에 배포합니다.

## 구조

```
content/posts/<게시판>/<번호>.json   ← 글 한 편 = 파일 하나 (제목·날짜·본문·사진 목록)
build/build_site.py                  ← content/ 를 읽어 _site/ 에 HTML 을 짓는다
admin/index.html                     ← 숨은 글쓰기 화면 (https://namja2-cyber.github.io/admin/)
css/ js/ fonts/ images/ img/ files/  ← 그대로 배포되는 자산 (사진은 img/, 첨부는 files/)
.github/workflows/deploy.yml         ← 푸시되면 짓고 배포
robots.txt                       ← 일반 페이지는 열고 /admin/·/memo/ 만 막음 (빌드 때 자동 생성)
sitemap.xml                      ← 검색엔진에 보일 공개 페이지 목록 (빌드 때 자동 생성 — /admin/·/memo/·404.html 제외)
```

- 게시판 키: `satnam3` 남자의 낙서 · `satnam2` 남자의 요리 · `gallery` 테마갤러리 ·
  `satnam1` 자유게시판 · `notice` 보물창고 · `satnam4` 즐거운 세상 · `img` 이미지 창고 ·
  `scratch` 쓰다 만 낙서
- 글 JSON: `{key, no, title, date:"YYYY-MM-DD HH:MM", author, hit, vote, body:"<p>…</p>",
  plain, images:[{name,src,thumb}], files:[], position:"above"|"below"}`
- 사진: `img/uploads/` (본문용 긴 변 1,600px JPEG) · `img/uploads/thumb/` (720px)

## 짓기

```bash
python3 build/build_site.py          # _site/ 에 짓는다 (SITE_OUT 로 위치 변경 가능)
```

## 관리자 화면

`/admin/` — 대문·메뉴·게시판 어디에도 링크가 없습니다. `noindex, nofollow, noarchive, nosnippet` 이고
`robots.txt` 에서도 막혀 있습니다. GitHub 의 **관리자 열쇠**(Fine-grained token,
이 저장소의 Contents Read and write 만)를 한 번 넣으면 그 브라우저(localStorage)에
기억되어 다음부터는 바로 열립니다.

- 글쓰기: 게시판·제목·날짜·본문(엔터 = 문단)·사진 여러 장(브라우저에서 1,600px JPEG 로 줄여 업로드)
- 글 관리: 제목/게시판으로 찾아 고치기·지우기
- 저장하면 GitHub API 로 사진과 글을 한 커밋으로 올리고, Actions 가 지어 배포합니다.


## 손님 인사(방명록)

`guestbook.html` — 손님이 회원가입·로그인 없이 이름(닉네임), 비밀번호(삭제용), 인사말을 남기는 방명록.
글은 Cloudflare Worker + D1 에 쌓이고, 페이지는 그 서버에서 바로 불러와 그린다(빌드 때 다시 짓지 않아도 됨).

- 페이지: `guestbook.html` · 화면 `css/guestbook.css` · 동작 `js/guestbook.js`
- 서버 코드: `guestbook/worker.js` (Worker 이름 `satnam-guestbook`)
- 서버 주소: `https://satnam-guestbook.satnam-live.workers.dev` — `build/build_site.py` 의 `GUESTBOOK_API`
- 저장소: Cloudflare D1 `satnam-guestbook` 의 `entries` 표
- 스팸 막기: 한글 퀴즈(서명한 확인표로 서버가 검사), 허니팟 칸, 링크·광고말 거르기,
  같은 곳에서 10분에 3번까지·하루 15번까지, 같은 글 하루 안에 다시 못 남기기
- 지우기: 글마다 정한 비밀번호(서버에 해시로만 저장) 또는 관리자 열쇠(`X-Admin-Key`)

계정 정보와 열쇠는 저장소에 올리지 않는다(`guestbook/secrets.json`, `guestbook/credentials.md` — .gitignore).
Worker 코드를 고치면 `guestbook/worker.js` 를 Cloudflare API(Workers Scripts:Edit)로 다시 올린다.

## 방문자 수

하루에 몇 명이 왔는지만 조용히 센다. 어디서 왔는지, 누구인지는 남기지 않는다.

- 세는 곳: 홈페이지 모든 쪽 맨 아래의 아주 작은 스크립트(빌드할 때 `build/build_site.py`가 넣는다).
  브라우저마다 하루 한 번만 `localStorage`의 `satnam_visited_YYYY-MM-DD`로 표시해 두고,
  처음일 때만 `POST .../api/visit`을 부른다(`navigator.sendBeacon`, 안 되면 `fetch`).
- **관리자 화면(`/admin/`)에는 이 스크립트가 없어서** 글 관리하러 들어온 것은 세지 않는다.
- 서버: 같은 Worker의 `POST /api/visit`(한국 시간 오늘 날짜의 `daily_visits.count`를 1 올림),
  `GET /api/stats`(`오늘·어제·전체·최근 7일`). 표는 `daily_visits (day TEXT PRIMARY KEY, count INTEGER)`.
- 보이는 곳: 관리자 화면 위쪽의 작은 띠 `방문자 · 오늘 N명 · 어제 N명 · 전체 N명`(띠를 누르면 새로 고침).
- 우리 홈페이지에서 온 요청(`Origin: https://namja2-cyber.github.io` 또는 Origin 없는 요청)만 센다.

## 배포

저장소 Settings → Pages → Build and deployment → Source: **GitHub Actions**.
`main` 에 푸시될 때마다 `.github/workflows/deploy.yml` 이 `_site` 를 올립니다.
