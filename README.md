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
robots.txt                           ← /admin/ 은 검색 로봇에게 감춤 (빌드 때 자동 생성)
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

`/admin/` — 대문·메뉴·게시판 어디에도 링크가 없습니다. `noindex, nofollow` 이고
`robots.txt` 에서도 막혀 있습니다. GitHub 의 **관리자 열쇠**(Fine-grained token,
이 저장소의 Contents Read and write 만)를 한 번 넣으면 그 브라우저(localStorage)에
기억되어 다음부터는 바로 열립니다.

- 글쓰기: 게시판·제목·날짜·본문(엔터 = 문단)·사진 여러 장(브라우저에서 1,600px JPEG 로 줄여 업로드)
- 글 관리: 제목/게시판으로 찾아 고치기·지우기
- 저장하면 GitHub API 로 사진과 글을 한 커밋으로 올리고, Actions 가 지어 배포합니다.

## 배포

저장소 Settings → Pages → Build and deployment → Source: **GitHub Actions**.
`main` 에 푸시될 때마다 `.github/workflows/deploy.yml` 이 `_site` 를 올립니다.
