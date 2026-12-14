#!/usr/bin/env python3
"""생활의 단편 정적 홈페이지 빌드 (GitHub Pages)."""
import os, json, re, html, math, datetime, glob, shutil
from urllib.parse import quote

# 저장소 뿌리 = 이 파일의 두 단계 위 (build/build_site.py)
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.environ.get('SITE_OUT') or os.path.join(REPO, '_site')
CONTENT = os.path.join(REPO, 'content', 'posts')
BASE_URL = 'https://namja2-cyber.github.io'

# 그대로 복사해 넣을 정적 자산 (저장소 뿌리에 있다)
ASSETS = ['css', 'js', 'fonts', 'images', 'img', 'files', 'memo', 'mini-pickle']
ASSET_FILES = ['favicon.svg']

BOARDS = {
    'satnam3': dict(name='남자의 낙서', file='nakseo', desc='밥 짓고 장사하며 지나온 날들의 낙서. 수필과 단상.', group='main'),
    'satnam2': dict(name='남자의 요리', file='yori', desc='주방에서 만든 것들, 그리고 그날의 밥상.', group='main'),
    'gallery': dict(name='테마갤러리', file='sajin', desc='카메라에 담은 풍경과 사람들.', group='main'),
    'satnam1': dict(name='자유게시판', file='jayu', desc='손님들과 오가던 자리에 남긴 내 글.', group='main'),
    'satnam4': dict(name='즐거운 세상', file='jeulgeoun', desc='웃고 떠든 날들의 기록.', group='drawer'),
    'img': dict(name='이미지 창고', file='imiji', desc='사진 몇 장.', group='drawer'),
    'scratch': dict(name='쓰다 만 낙서', file='scratch', desc='글감과 미완의 글을 모아 두는 자리.', group='drawer'),
}
ORDER = ['satnam3', 'satnam2', 'gallery', 'satnam1', 'satnam4', 'img', 'scratch']

posts = []
for fp in sorted(glob.glob(os.path.join(CONTENT, '*', '*.json'))):
    if os.path.basename(fp).startswith('_'):
        continue
    with open(fp, encoding='utf-8') as f:
        item = json.load(f)
    if item.get('key') not in BOARDS:
        continue
    posts.append(item)

for p in posts:
    p['url'] = f"post/{p['key']}-{p['no']}.html"
    p['bname'] = BOARDS[p['key']]['name']
    p['bfile'] = BOARDS[p['key']]['file']
    p['short'] = BOARDS[p['key']]['name'].replace('남자의 ', '')
    # 글에 딸린 사진 / 붙임 파일 (content/posts/*.json 의 images·files)
    p['imgs'] = [dict(name=im['name'], url='../' + im['src'],
                      thumb='../' + (im.get('thumb') or im['src']))
                 for im in p.get('images', [])]
    p['files'] = [dict(name=f['name'], url='../' + f['src'], size=f.get('size'))
                  for f in p.get('files', [])]
    p.setdefault('comments', [])
    p.setdefault('hit', 0)
    p.setdefault('vote', 0)
    p['excerpt'] = re.sub(r'\s+', ' ', p['plain']).strip()
    p['thumb'] = p['imgs'][0]['thumb'] if p['imgs'] else None
    p['ymd'] = p['date'][:10]
    p['yy.mm.dd'] = p['ymd'].replace('-', '.')
    p['year'] = p['date'][:4]
    p['monthday'] = p['date'][5:10].replace('-', '.')

by_board = {k: [] for k in BOARDS}
for p in sorted(posts, key=lambda x: (x['date'], x['no'])):
    by_board[p['key']].append(p)
for k in by_board:
    by_board[k].sort(key=lambda x: x['date'], reverse=True)
latest = sorted(posts, key=lambda x: (x['date'], x['no']), reverse=True)

def esc(s):
    return html.escape(s, quote=True)

def attr(s):
    return html.escape(s, quote=True)

NAV = [
    ('satnam3', '남자의 낙서'), ('satnam2', '남자의 요리'), ('gallery', '테마갤러리'),
    ('satnam1', '자유게시판'), ('guestbook', '손님 인사'), ('archive', '전체 글'), ('search', '찾기'),
]

# 손님 인사(방명록) 글을 받는 곳 — Cloudflare Worker
GUESTBOOK_API = 'https://satnam-guestbook.satnam-live.workers.dev'

# 방문자 수를 세는 곳 (같은 Worker)
VISIT_API = GUESTBOOK_API + '/api/visit'

# 아주 가벼운 방문 표시 — 하루에 한 번만 센다.
# 관리자 화면(/admin/)은 이 page()를 거치지 않으므로 여기에 이 스크립트가 들어가지 않는다.
VISIT_SCRIPT = ("<script>\n"
  "(function(){try{\n"
  "  var d=new Date(Date.now()+9*36e5).toISOString().slice(0,10),k='satnam_visited_'+d;\n"
  "  if(localStorage.getItem(k))return;\n"
  "  localStorage.setItem(k,'1');\n"
  "  var u='" + VISIT_API + "',sent=false;\n"
  "  try{if(navigator.sendBeacon)sent=navigator.sendBeacon(u);}catch(e){}\n"
  "  if(!sent){try{fetch(u,{method:'POST',keepalive:true});}catch(e){}}\n"
  "}catch(e){}})();\n"
  "</script>")

def head(root, title, desc, extra='', og_image=None, canonical=None):
    ogimg = f"{BASE_URL}/{og_image.lstrip('/')}" if og_image else f"{BASE_URL}/images/og.jpg"
    can = f"\n<link rel=\"canonical\" href=\"{BASE_URL}/{canonical}\">" if canonical else ''
    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{attr(desc)}">
<meta property="og:type" content="website">
<meta property="og:title" content="{attr(title)}">
<meta property="og:description" content="{attr(desc)}">
<meta property="og:image" content="{ogimg}">
<meta property="og:site_name" content="생활의 단편">
<meta name="theme-color" content="#f6f0e3">
<meta name="google-site-verification" content="skXGhlZaKmRrqUxt45nP1u6puwdsmAi8yt7RIaSzqF8">
<meta name="naver-site-verification" content="ead86a111e8d279d0c57f8be4c1a7373e1ada2e5">
<link rel="icon" href="{root}favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{root}css/fonts.css">
<link rel="stylesheet" href="{root}css/site.css?v=20261214b">{can}{extra}
</head>"""

def header(root, active=None):
    items = []
    for key, label in NAV:
        if key == 'archive':
            href, on = f'{root}archive.html', active == 'archive'
        elif key == 'search':
            href, on = f'{root}search.html', active == 'search'
        elif key == 'guestbook':
            href, on = f'{root}guestbook.html', active == 'guestbook'
        else:
            href, on = f"{root}board/{BOARDS[key]['file']}.html", active == key
        if key in ('satnam3', 'satnam2'):
            label = '<span class="nb">남자의 </span>' + label.replace('남자의 ', '')
        elif key == 'gallery':
            label = '<span class="nb">테마</span>갤러리'
        items.append(f'<a href="{href}"{" class=\"on\"" if on else ""}>{label}</a>')
    nav = '\n      <span class="sep">·</span>\n      '.join(items)
    # 관리자 화면(/admin/) — 열쇠를 가진 사람만 들어가는 자리라 주소를 숨기지 않고 작은 알약 단추로 둔다.
    nav += f'\n      <a class="admin-btn" href="{root}admin/" title="관리자 화면">관리</a>'
    return f"""<div class="topline"></div>
<header class="site-head">
  <div class="head-row">
    <a class="brand" href="{root}index.html">생활의 단편<span class="tagline">SINCE 2002 · 남자2의 낙서장</span></a>
    <nav class="nav">
      {nav}
    </nav>
  </div>
</header>"""

def footer(root):
    return f"""<footer class="site-foot">
  <div class="f-title">생활의 단편</div>
  <div class="f-links">
    <a href="{root}about.html">이 홈페이지에 대하여</a>
    <a href="{root}archive.html">전체 글</a>
    <a href="{root}board/nakseo.html">남자의 낙서</a>
    <a href="{root}board/sajin.html">테마갤러리</a>
    <a href="{root}guestbook.html">손님 인사</a>
    <a href="{root}search.html">찾기</a>
    <a href="{root}admin/">관리</a>
  </div>
  <div>2002년부터 이어 온 남자2의 기록 · 글과 사진은 남자2의 것입니다.</div>
  <div class="fine">SINCE 2002 · 생활의 단편</div>
</footer>"""

def page(root, title, desc, body, active=None, extra_head='', canonical=None, og_image=None):
    return head(root, title, desc, extra_head, og_image, canonical) + f"""
<body>
{header(root, active)}
{body}
{footer(root)}
{VISIT_SCRIPT}
</body>
</html>
"""

# 깨끗한 새 빌드
if os.path.isdir(SITE):
    shutil.rmtree(SITE)
os.makedirs(SITE, exist_ok=True)


def write(path, content):
    full = os.path.join(SITE, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    open(full, 'w', encoding='utf-8').write(content)

# 검색엔진에 보일 공개 페이지 목록 — sitemap.xml 은 이 목록으로 짓는다.
# 관리자 화면(/admin/)과 비밀 메모장(/memo/), 404.html 은 여기에 넣지 않는다.
SITEMAP = []
site_lastmod = latest[0]['date'][:10] if latest else datetime.date.today().isoformat()

def sitemap_add(path, lastmod, freq, pri):
    SITEMAP.append(dict(path=path, lastmod=lastmod or site_lastmod, freq=freq, pri=pri))

# ---------------------------------------------------------------- 대문
slides = []
for i, p in enumerate([x for x in by_board['gallery'] if x['imgs']]):
    img_src = p['imgs'][0]['url'].replace('../', '')
    cls = 'slide active' if i == 0 else 'slide'
    slides.append(f"""<a class="{cls}" href="{p['url']}" title="{attr(p['title'])}">
        <img src="{img_src}" alt="{attr(p['title'])}" loading="{'eager' if i < 2 else 'lazy'}">
        <span class="s-cap"><strong>{esc(p['title'])}</strong><small>{p['yy.mm.dd']}</small></span></a>""")
slide_total = len(slides)

latest_items = []
for p in latest[:6]:
    latest_items.append(f"""<li><a href="{p['url']}">
        <span class="d">{p['yy.mm.dd']}</span>
        <span class="t">{esc(p['title'])}<small>{esc(p['excerpt'][:84])}</small></span>
        <span class="b">{esc(p['short'])}</span>
      </a></li>""")

board_rows = []
for group, label in (('main', '주로 쓰는 곳'), ('drawer', '오래된 서랍')):
    rows = []
    for k in ORDER:
        if BOARDS[k]['group'] != group:
            continue
        b = BOARDS[k]
        n = len(by_board[k])
        recents = by_board[k][:5]
        if recents:
            ritems = ''.join(
                f'<a class="recent-item" href="{rp["url"]}" title="{attr(rp["title"])}">'
                f'<span class="r-title">{esc(rp["title"])}</span>'
                f'<span class="r-date">{rp["yy.mm.dd"]}</span></a>'
                for rp in recents
            )
            recent_html = f'<div class="recent-box">{ritems}</div>'
        else:
            recent_html = ''
        rows.append(f"""<li><div class="board-row">
          <div class="board-top">
            <a class="board-link" href="board/{b['file']}.html"><span class="name">{b['name']}</span></a>
            <span class="n">{n}편</span>
          </div>
          {recent_html}
        </div></li>""")
    board_rows.append(f'<ul class="boards" style="margin-bottom:38px">\n' + '\n'.join(rows) + '\n</ul>')

home_body = f"""
<main>
  <section class="hero">
    <p class="kicker">A QUIET PLACE FOR ORDINARY DAYS</p>
    <h1>생활의 단편</h1>
    <div class="rule"></div>
    <p class="poem">낮고 은밀한 몸짓으로<br>치열하게 살아 움직이는<br>생활의 단편 속으로<br>망명해버린 남자의 기록</p>
  </section>

  <div class="wrap">
    <section class="section">
      <div class="sec-head"><h2>요즘 쓴 글</h2><a class="more" href="archive.html">전체 글 보기 →</a></div>
      <ul class="latest">
        {''.join(latest_items)}
      </ul>
    </section>

    <section class="section">
      <div class="sec-head"><h2>게시판</h2><span class="more">일곱 개의 방</span></div>
      {board_rows[0]}
      <p class="sec-head" style="margin:0 0 12px"><span class="more" style="letter-spacing:.16em;color:#b3a58c;font-size:10.5px">오래된 서랍</span></p>
      {board_rows[1]}
    </section>

    <section class="section">
      <div class="sec-head"><h2>사진</h2><a class="more" href="board/sajin.html">테마갤러리 →</a></div>
      <style>
      .slideshow{{position:relative;height:480px;width:100%;overflow:hidden;background:#1a1713;border-radius:4px}}
      .slideshow .slides{{position:relative;width:100%;height:100%}}
      .slideshow .slide{{position:absolute;inset:0;opacity:0;pointer-events:none;transition:opacity .6s ease;display:block}}
      .slideshow .slide.active{{opacity:1;pointer-events:auto;z-index:1}}
      .slideshow .slide img{{width:100%;height:100%;object-fit:contain;display:block}}
      .slideshow .s-cap{{position:absolute;left:0;right:0;bottom:0;padding:24px 18px 12px;color:#fff8ea;display:flex;justify-content:space-between;align-items:baseline;gap:12px;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(20,16,12,.78))}}
      .slideshow .s-cap strong{{font-family:var(--serif,serif);font-size:15px;font-weight:500}}
      .slideshow .s-cap small{{font-size:11.5px;color:#d6cbb8;white-space:nowrap}}
      .slideshow .s-btn{{position:absolute;top:50%;transform:translateY(-50%);z-index:2;width:38px;height:38px;border:none;border-radius:50%;background:rgba(24,20,15,.55);color:#fff8ea;font-size:22px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background .2s}}
      .slideshow .s-btn:hover{{background:rgba(24,20,15,.85)}}
      .slideshow .s-prev{{left:12px}}
      .slideshow .s-next{{right:12px}}
      .slideshow .s-count{{position:absolute;top:12px;right:14px;z-index:2;padding:3px 9px;border-radius:12px;background:rgba(24,20,15,.55);color:#f3eadb;font-size:11px}}
      </style>
      <div class="slideshow" id="home-slideshow">
        <div class="slides">
          {''.join(slides)}
        </div>
        <button type="button" class="s-btn s-prev" aria-label="이전 사진">‹</button>
        <button type="button" class="s-btn s-next" aria-label="다음 사진">›</button>
        <span class="s-count">1 / {slide_total}</span>
      </div>
      <script>
      (function(){{
        var box=document.getElementById('home-slideshow');if(!box)return;
        var items=box.querySelectorAll('.slide'),cnt=box.querySelector('.s-count');
        var cur=0,tot=items.length,timer=null;if(tot<2)return;
        function show(n){{
          items[cur].classList.remove('active');
          cur=(n+tot)%tot;
          items[cur].classList.add('active');
          if(cnt)cnt.textContent=(cur+1)+' / '+tot;
        }}
        function start(){{stop();timer=setInterval(function(){{show(cur+1);}},4000);}}
        function stop(){{if(timer){{clearInterval(timer);timer=null;}}}}
        box.querySelector('.s-prev').addEventListener('click',function(e){{e.preventDefault();show(cur-1);start();}});
        box.querySelector('.s-next').addEventListener('click',function(e){{e.preventDefault();show(cur+1);start();}});
        box.addEventListener('mouseenter',stop);
        box.addEventListener('mouseleave',start);
        var sx=0;
        box.addEventListener('touchstart',function(e){{sx=e.touches[0].clientX;stop();}},{{passive:true}});
        box.addEventListener('touchend',function(e){{
          var dx=e.changedTouches[0].clientX-sx;
          if(Math.abs(dx)>40)show(dx<0?cur+1:cur-1);
          start();
        }},{{passive:true}});
        start();
      }})();
      </script>
    </section>
  </div>
</main>
"""
write('index.html', page('', '생활의 단편 — 남자2의 낙서장',
    '2002년부터 이어 온 남자의 기록, 생활의 단편. 밥장사하며 지나온 날들과 주방, 카메라에 담은 풍경과 사람들, 오래된 손님들의 이야기를 모았습니다.',
    home_body, canonical='index.html'))
sitemap_add('index.html', site_lastmod, 'daily', '1.0')

# ---------------------------------------------------------------- 게시판 목록
PAGE_SIZE = 25
PHOTO_PAGE_SIZE = 15

def pager(current, total, base_url, root='../'):
    if total <= 1:
        return ''
    out = []
    def url(i):
        return f"{base_url}.html" if i == 1 else f"{base_url}-{i}.html"
    if current > 1:
        out.append(f'<a href="{url(current-1)}" aria-label="이전 쪽">‹</a>')
    for i in range(1, total + 1):
        if total > 9 and 2 <= i <= total - 1 and abs(i - current) > 1:
            if i == 2 or i == total - 1:
                out.append('<span>…</span>')
            continue
        if i == current:
            out.append(f'<span class="on">{i}</span>')
        else:
            out.append(f'<a href="{url(i)}">{i}</a>')
    if current < total:
        out.append(f'<a href="{url(current+1)}" aria-label="다음 쪽">›</a>')
    return '<nav class="pager">' + ''.join(out) + '</nav>'

def list_item(p, root='../'):
    thumb = f'<img class="thumb" src="{p["imgs"][0]["thumb"]}" alt="" loading="lazy">' if p['imgs'] else ''
    cnt = f'<span class="cnt">댓글 {len(p["comments"])}</span>' if p['comments'] else ''
    return f"""<li class="item"><a href="{root}{p['url']}">
      <span>
        <span class="meta"><span>{p['yy.mm.dd']}</span><span>{esc(p['author'])}</span>{cnt}</span>
        <h3>{esc(p['title'])}</h3>
        <p>{esc(p['excerpt'][:130])}</p>
      </span>
      {thumb}
    </a></li>"""

for key in ORDER:
    b = BOARDS[key]
    items = by_board[key]
    is_photo = key == 'gallery'
    size = PHOTO_PAGE_SIZE if is_photo else PAGE_SIZE
    pages = max(1, math.ceil(len(items) / size))
    for pg in range(1, pages + 1):
        chunk = items[(pg - 1) * size: pg * size]
        if is_photo:
            cards = []
            for p in chunk:
                if p['imgs']:
                    cards.append(f"""<li><a class="pcard" href="../{p['url']}">
                      <div class="ph"><img src="{p['imgs'][0]['thumb']}" alt="{attr(p['title'])}" loading="lazy"></div>
                      <div class="t">{esc(p['title'])}</div>
                      <div class="d">{p['yy.mm.dd']}</div></a></li>""")
                else:
                    cards.append(f"""<li><a class="pcard" href="../{p['url']}">
                      <div class="ph" style="display:grid;place-items:center;color:#b3a48b;font-size:12px">사진 없이 남은 글</div>
                      <div class="t">{esc(p['title'])}</div>
                      <div class="d">{p['yy.mm.dd']}</div></a></li>""")
            listing = f'<ul class="pgrid">{"".join(cards)}</ul>'
        else:
            listing = f'<ul class="list">{"".join(list_item(p) for p in chunk)}</ul>'
        pag = pager(pg, pages, f"{b['file']}")
        title = f"{b['name']}" + (f" · {pg}쪽" if pg > 1 else "") + " — 생활의 단편"
        body = f"""
<main>
  <header class="page-head{' wide' if is_photo else ''}">
    <p class="eyebrow">생활의 단편</p>
    <h1>{b['name']}</h1>
    <p class="facts">글 {len(items)}편{f' · {pg}/{pages}쪽' if pages > 1 else ''}</p>
  </header>
  {listing}
  {pag}
</main>"""
        fname = f"board/{b['file']}.html" if pg == 1 else f"board/{b['file']}-{pg}.html"
        write(fname, page('../', title, f"{b['name']} — {b['desc']}", body, active=key,
                          canonical=fname))
        sitemap_add(fname, items[0]['date'][:10] if items else site_lastmod, 'weekly', '0.8')

# ---------------------------------------------------------------- 글
def fmt_size(n):
    if not n:
        return ''
    if n > 1024 * 1024:
        return f'{n/1024/1024:.1f}MB'
    return f'{max(1, round(n/1024))}KB'

def figure(im, caption=None):
    label = caption or im['name']
    return f"""<figure class="fig"><img src="{im['url']}" alt="{attr(label)}" loading="lazy"><figcaption>{esc(label)}</figcaption></figure>"""

for key in ORDER:
    b = BOARDS[key]
    arr = by_board[key]  # 최신순
    asc = list(reversed(arr))
    for i, p in enumerate(asc):
        older = asc[i - 1] if i > 0 else None
        newer = asc[i + 1] if i + 1 < len(asc) else None
        root = '../'
        # 사진: 갤러리는 본문 위, 나머지는 본문 아래
        position = p.get('position') or ('above' if key == 'gallery' else 'below')
        figs = ''.join(figure(x, f"{p['title']} · {p['yy.mm.dd']}" if (key == 'gallery' and i == 0) else None) for i, x in enumerate(p['imgs']))
        if position == 'above' and figs:
            article_inner = figs + f'<div class="prose">{p["body"]}</div>'
        else:
            article_inner = f'<div class="prose">{p["body"]}</div>'
            if figs:
                article_inner += f'<div class="figlabel">사진</div>' + figs
        file_links = ''
        if p['files']:
            links = ''.join(
                f'<a class="dl" href="{f["url"]}" download>내려받기 · {esc(f["name"])}'
                + (f' <span style="color:#a2947d">{fmt_size(f.get("size"))}</span>' if f.get('size') else '')
                + '</a> '
                for f in p['files'])
            file_links = f'<div class="attach-note">붙임 파일<br>{links}</div>'
        cm_html = ''
        if p['comments']:
            cs = ''.join(f"""<div class="comment">
              <div class="who">{esc(c['name'])}<span class="when">{esc(c['date'])}</span></div>
              <p>{esc(c['text'])}</p></div>""" for c in p['comments'])
            cm_html = f"""<section class="comments">
            <h2>댓글 {len(p['comments'])}</h2>
            {cs}
            </section>"""
        def nav_card(q, cls, lab):
            if not q:
                return f'<a class="{cls} empty" aria-hidden="true"></a>'
            return f"""<a class="{cls}" href="{root}{q['url']}"><span class="lab">{lab}</span><span class="ti">{esc(q['title'])}</span></a>"""
        prev_html = nav_card(older, 'prev', '이전 글 · 옛 글')
        next_html = nav_card(newer, 'next', '다음 글 · 새 글')
        meta_desc = p['excerpt'][:150]
        body = f"""
<main>
  <div class="post-wrap">
    <div class="crumb"><a href="{root}index.html">생활의 단편</a> · <a href="{root}board/{b['file']}.html">{b['name']}</a></div>
    <header class="post-head">
      <div class="board">{b['name']}</div>
      <h1>{esc(p['title'])}</h1>
      <div class="meta">{esc(p['author'])}<span class="dot">·</span>{p['date'][:10].replace('-', '.')}<span class="dot">·</span>조회 {p['hit']:,}{f'<span class="dot">·</span>댓글 {len(p["comments"])}' if p['comments'] else ''}</div>
    </header>
    <article class="article">
      {article_inner}
      {file_links}
    </article>
  </div>
  {cm_html}
  <nav class="post-nav">
    {prev_html}
    {next_html}
  </nav>
  <div class="post-wrap" style="padding-top:26px"><a class="more" href="{root}board/{b['file']}.html" style="font-size:12px;color:#9a8d78">← {b['name']} 목록으로</a></div>
</main>"""
        write(p['url'], page(root, f"{p['title']} — {b['name']}", meta_desc, body, active=key,
                             canonical=p['url'], og_image=p['imgs'][0]['url'].replace('../', '') if p['imgs'] else None))
        sitemap_add(p['url'], p['date'][:10], 'monthly', '0.6')

# ---------------------------------------------------------------- 전체 글
years = {}
for p in latest:
    years.setdefault(p['year'], []).append(p)
year_blocks = []
for y in sorted(years, reverse=True):
    rows = ''.join(f"""<li><a href="{p['url']}"><span class="d">{p['monthday']}</span><span class="t">{esc(p['title'])}</span><span class="b">{p['bname']}</span></a></li>""" for p in years[y])
    year_blocks.append(f"""<section class="year"><h2>{y}<small>{len(years[y])}편</small></h2><ul class="years">{rows}</ul></section>""")
jump = ''.join(f'<a href="board/{BOARDS[k]["file"]}.html">{BOARDS[k]["name"]} {len(by_board[k])}</a>' for k in ORDER)
archive_body = f"""
<main>
  <header class="page-head">
    <p class="eyebrow">ARCHIVE</p>
    <h1>전체 글</h1>
    <p class="desc">2003년부터 2026년까지, 일곱 개의 방에 남긴 글 {len(posts)}편.</p>
    <p class="facts">글 {len(posts)}편 · 사진 {sum(len(p['imgs']) for p in posts)}장</p>
  </header>
  <div class="board-jump">{jump}</div>
  {''.join(year_blocks)}
</main>"""
write('archive.html', page('', '전체 글 — 생활의 단편', f"생활의 단편에 남긴 글 {len(posts)}편을 연도별로 모았습니다.", archive_body, active='archive', canonical='archive.html'))
sitemap_add('archive.html', site_lastmod, 'weekly', '0.7')

# ---------------------------------------------------------------- 검색
search_body = """
<main>
  <header class="page-head narrow">
    <p class="eyebrow">SEARCH</p>
    <h1>찾기</h1>
    <p class="desc">제목과 글 속의 말로 찾아봅니다.</p>
  </header>
  <form class="searchbar" id="searchForm" role="search">
    <input id="q" type="search" placeholder="예: 파전, 섬진강, 고양이" autocomplete="off" aria-label="검색어">
    <button type="submit">찾기</button>
  </form>
  <div class="chips" id="chips"></div>
  <p class="search-info" id="info">검색어를 넣어 보세요.</p>
  <ul class="results" id="results"></ul>
</main>
<script src="js/search.js"></script>
"""
write('search.html', page('', '찾기 — 생활의 단편', '생활의 단편의 글을 제목과 본문으로 찾아봅니다.', search_body, active='search', canonical='search.html'))
sitemap_add('search.html', site_lastmod, 'monthly', '0.3')

# ---------------------------------------------------------------- 손님 인사(방명록)
guestbook_body = f"""
<main>
  <header class="gb-head">
    <p class="eyebrow">GUESTBOOK</p>
    <h1>손님 인사</h1>
    <p class="desc">오다가 들른 분들이 인사 한 줄 남기고 가는 자리입니다.<br>회원가입도 로그인도 없이 이름과 짧은 비밀번호, 인사말만 적으시면 바로 올라갑니다.</p>
    <p class="facts">한글 퀴즈로 광고 봇을 막고 있습니다</p>
  </header>

  <div class="gb-wrap">
    <form class="gb-form-card" id="gb-form" novalidate>
      <h2>인사 남기기</h2>
      <p class="hint">비밀번호는 나중에 내 글을 지울 때만 씁니다. 다른 사람에게는 보이지 않습니다.</p>

      <div class="gb-row">
        <div class="gb-field">
          <label for="gb-name">이름 (닉네임)</label>
          <input id="gb-name" type="text" maxlength="20" autocomplete="nickname" placeholder="예: 지나가던 나그네">
        </div>
        <div class="gb-field">
          <label for="gb-pw">비밀번호 <span class="small">(삭제용, 4자 이상)</span></label>
          <input id="gb-pw" type="password" maxlength="20" autocomplete="new-password" placeholder="나만 아는 숫자 네 자리">
        </div>
      </div>

      <div class="gb-field">
        <label for="gb-message">인사말 <span class="gb-count" id="gb-message-count">0 / 500</span></label>
        <textarea id="gb-message" maxlength="500" placeholder="잘 보고 갑니다. 이런 글 오래오래 써 주세요."></textarea>
      </div>

      <div class="gb-quiz">
        <p class="q">한글 퀴즈 — <b id="gb-quiz-q">불러오는 중…</b></p>
        <label class="gb-sr" for="gb-answer">퀴즈 답</label>
        <input id="gb-answer" type="text" maxlength="20" autocomplete="off" placeholder="답을 적어 주세요">
        <p class="why">광고 봇을 막기 위한 쉬운 질문입니다. 띄어쓰기 없이 적어도 됩니다.</p>
      </div>

      <div class="gb-hp" aria-hidden="true">
        <label>website<input id="gb-website" type="text" tabindex="-1" autocomplete="off"></label>
      </div>

      <button class="gb-submit" id="gb-submit" type="submit">인사 남기기</button>
      <p class="gb-msg" id="gb-msg" aria-live="polite"></p>
      <p class="gb-note">남겨 주신 인사는 바로 이 자리에 올라갑니다. 광고·욕설·링크가 들어간 글은 올라가지 않습니다.<br>도배를 막기 위해 같은 곳에서 짧은 시간에 여러 번 남기시면 잠시 기다리셔야 합니다.</p>
    </form>

    <div class="gb-list-head"><h2>남겨 주신 인사</h2><span class="n" id="gb-count"></span></div>
    <p class="gb-list-msg" id="gb-list-msg" aria-live="polite"></p>
    <ul class="gb-list" id="gb-list"></ul>
    <p class="gb-empty" id="gb-empty" hidden>아직 남겨 주신 인사가 없습니다. 첫 인사를 남겨 보세요.</p>
    <div class="gb-more-wrap"><button class="gb-more" id="gb-more" type="button" hidden>인사 더 보기</button></div>
    <p class="gb-end">지우고 싶은 내 글은 글 옆의 '지우기'를 눌러 비밀번호를 넣으시면 됩니다.</p>
  </div>
</main>
<script>window.GB_API = "{GUESTBOOK_API}";</script>
<script src="js/guestbook.js?v=3"></script>
"""
write('guestbook.html', page('', '손님 인사 — 생활의 단편',
    '생활의 단편에 들른 손님들이 로그인 없이 이름과 인사말을 남기는 방명록입니다.',
    guestbook_body, active='guestbook', canonical='guestbook.html',
    extra_head='<link rel="stylesheet" href="css/guestbook.css?v=3">'))
sitemap_add('guestbook.html', site_lastmod, 'weekly', '0.5')

# ---------------------------------------------------------------- 소개
about_body = f"""
<main>
  <div class="about">
    <h1>이 홈페이지에 대하여</h1>
    <p>생활의 단편은 2002년 겨울에 문을 연 남자2의 낙서장입니다. 밥장사하며 지나온 날들, 주방에서 만든 것들, 카메라에 담은 풍경과 사람들, 그리고 자유게시판에 오래 남겨 온 내 글들을 한곳에 모아 두었습니다.</p>
    <p>잘 쓴 글도, 대단한 기록도 아닙니다. 다만 그날의 공기와 냄새, 지나가며 들었던 말 한마디 같은 것들을 잊지 않으려고 적어 두었습니다. 그 적음이 스물 몇 해를 지나 여기까지 왔습니다.</p>
    <p class="poem">낮고 은밀한 몸짓으로<br>치열하게 살아 움직이는<br>생활의 단편 속으로<br>망명해버린 남자의 기록</p>
    <dl>
      <dt>시작</dt><dd>2002년</dd>
      <dt>남긴 글</dt><dd>{len(posts)}편 · 사진 {sum(len(p['imgs']) for p in posts)}장</dd>
      <dt>방</dt><dd>남자의 낙서 · 남자의 요리 · 테마갤러리 · 자유게시판 · 보물창고 · 즐거운 세상 · 이미지 창고 · 쓰다 만 낙서</dd>
      <dt>남자2</dt><dd>경남 하동에서 밥장사를 합니다.</dd>
    </dl>
    <p style="margin-top:34px;font-size:13.5px;color:#8b8070;line-height:1.9">오래된 사진 몇 장은 서버에 원본이 남아 있지 않아 함께 싣지 못했습니다. 예전 자유게시판에 손님들이 남긴 글과 댓글은 이 새 집에 옮기지 않고, 남자2가 쓴 글만 모았습니다. 2026년 11월, 카페24에 있던 글과 사진을 백업해 이 집을 다시 지었습니다.</p>
    <div class="sign">남자2</div>
  </div>
</main>"""
write('about.html', page('', '이 홈페이지에 대하여 — 생활의 단편', '2002년부터 이어 온 남자2의 낙서장, 생활의 단편을 소개합니다.', about_body, canonical='about.html'))
sitemap_add('about.html', site_lastmod, 'monthly', '0.5')

# ---------------------------------------------------------------- 404
notfound = """
<main>
  <div class="about" style="text-align:center;padding-top:110px">
    <p class="eyebrow">404</p>
    <h1>쪽지를 찾지 못했습니다</h1>
    <p>주소가 바뀌었거나, 오래전에 내려간 글일 수 있습니다.</p>
    <p style="margin-top:30px"><a href="/index.html" style="border-bottom:1px solid #cbb894;color:#8a7c63">대문으로 돌아가기</a></p>
  </div>
</main>"""
write('404.html', page('', '쪽지를 찾지 못했습니다 — 생활의 단편', '찾으시는 쪽지가 없습니다.', notfound))

# ---------------------------------------------------------------- 검색 데이터
sdata = [dict(t=p['title'], b=p['bname'], k=p['key'], n=p['no'], d=p['yy.mm.dd'], u=p['url'],
              x=p['excerpt'][:180], c=len(p['comments']), ph=bool(p['imgs'])) for p in latest]
os.makedirs(os.path.join(SITE, 'data'), exist_ok=True)
json.dump(sdata, open(os.path.join(SITE, 'data/posts.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# ---------------------------------------------------------------- 정적 자산 복사
for name in ASSETS:
    src = os.path.join(REPO, name)
    if os.path.isdir(src):
        shutil.copytree(src, os.path.join(SITE, name), dirs_exist_ok=True)
for name in ASSET_FILES:
    src = os.path.join(REPO, name)
    if os.path.isfile(src):
        shutil.copy2(src, os.path.join(SITE, name))

# 관리자 화면은 손님에게 보이지 않는 주소(/admin/)에만 둔다.
admin_src = os.path.join(REPO, 'admin')
if os.path.isdir(admin_src):
    shutil.copytree(admin_src, os.path.join(SITE, 'admin'), dirs_exist_ok=True)

# 검색 로봇 안내 (robots.txt) — 일반 페이지는 모두 열고, 관리자 화면과 비밀 메모장만 막는다.
with open(os.path.join(SITE, 'robots.txt'), 'w', encoding='utf-8') as f:
    f.write('# 생활의 단편\n'
            'User-agent: *\n'
            'Allow: /\n'
            'Disallow: /admin/\n'
            'Disallow: /memo/\n'
            'Disallow: /mini-pickle/\n'
            '\n'
            f'Sitemap: {BASE_URL}/sitemap.xml\n')

# 사이트 지도 (sitemap.xml) — 대문·게시판·모든 글·공개 페이지. /admin/·/memo/·404.html 은 뺀다.
rows = []
for e in SITEMAP:
    rows.append('  <url>\n'
                f'    <loc>{esc(BASE_URL + "/" + e["path"])}</loc>\n'
                f'    <lastmod>{e["lastmod"]}</lastmod>\n'
                f'    <changefreq>{e["freq"]}</changefreq>\n'
                f'    <priority>{e["pri"]}</priority>\n'
                '  </url>')
write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n'
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      + '\n'.join(rows) + '\n</urlset>\n')

print('posts', len(posts), 'pages built into', SITE)
print('sitemap', len(SITEMAP), 'urls')
print('counts', {BOARDS[k]['name']: len(by_board[k]) for k in ORDER})
