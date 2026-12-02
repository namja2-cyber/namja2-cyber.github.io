(function () {
  var data = [];
  var board = 'all';
  var qInput = document.getElementById('q');
  var info = document.getElementById('info');
  var results = document.getElementById('results');
  var chips = document.getElementById('chips');
  var form = document.getElementById('searchForm');
  var BOARDS = [
    ['all', '전체'], ['satnam3', '남자의 낙서'], ['satnam2', '남자의 요리'],
    ['gallery', '테마갤러리'], ['satnam1', '자유게시판'], ['notice', '보물창고'],
    ['satnam4', '즐거운 세상'], ['img', '이미지 창고'], ['scratch', '쓰다 만 낙서']
  ];

  function esc(s) {
    return s.replace(/[&<>"']/g, function (c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
    });
  }
  function norm(s) { return (s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }

  function buildChips() {
    chips.innerHTML = BOARDS.map(function (b) {
      return '<button type="button" class="chip' + (b[0] === board ? ' on' : '') +
        '" data-b="' + b[0] + '">' + b[1] + '</button>';
    }).join('');
    Array.prototype.forEach.call(chips.querySelectorAll('.chip'), function (el) {
      el.addEventListener('click', function () {
        board = el.getAttribute('data-b');
        Array.prototype.forEach.call(chips.querySelectorAll('.chip'), function (x) {
          x.classList.toggle('on', x === el);
        });
        run(false);
      });
    });
  }

  function snippet(text, q) {
    var i = norm(text).indexOf(q);
    if (i < 0) return text.slice(0, 110);
    var start = Math.max(0, i - 45);
    return (start > 0 ? '… ' : '') + text.slice(start, start + 140).trim() + (text.length > start + 140 ? ' …' : '');
  }

  function hl(text, q) {
    if (!q) return esc(text);
    var re = new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
    return esc(text).replace(re, '<mark style="background:#efe0c2;color:inherit">$1</mark>');
  }

  function run(push) {
    var q = norm(qInput.value);
    if (push !== false) {
      var u = new URL(location.href);
      if (q) u.searchParams.set('q', qInput.value.trim()); else u.searchParams.delete('q');
      if (board !== 'all') u.searchParams.set('b', board); else u.searchParams.delete('b');
      history.replaceState(null, '', u);
    }
    var rows = data.filter(function (p) { return board === 'all' || p.k === board; });
    if (!q) {
      info.textContent = rows.length + '편이 있습니다. 제목이나 글 속의 말을 넣어 보세요.';
      results.innerHTML = '';
      return;
    }
    var tokens = q.split(' ').filter(Boolean);
    var found = [];
    rows.forEach(function (p) {
      var t = norm(p.t), x = norm(p.x), b = norm(p.b);
      var hay = t + ' ' + x + ' ' + b;
      if (tokens.every(function (tk) { return hay.indexOf(tk) >= 0; })) {
        var rank = t.indexOf(q) >= 0 ? 0 : (x.indexOf(q) >= 0 ? 1 : 2);
        found.push([rank, p]);
      }
    });
    found.sort(function (a, b) {
      if (a[0] !== b[0]) return a[0] - b[0];
      return a[1].d < b[1].d ? 1 : -1;
    });
    info.textContent = '「' + qInput.value.trim() + '」 ' + found.length + '편';
    if (!found.length) {
      results.innerHTML = '';
      info.textContent += ' — 찾지 못했습니다. 다른 말로 해 보세요.';
      return;
    }
    results.innerHTML = found.slice(0, 60).map(function (f) {
      var p = f[1];
      return '<li><a href="' + p.u + '"><div class="t">' + hl(p.t, q) + '</div>' +
        '<div class="m"><b>' + esc(p.b) + '</b> · ' + p.d + (p.c ? ' · 댓글 ' + p.c : '') + '</div>' +
        '<div class="x">' + hl(snippet(p.x, q), q) + '</div></a></li>';
    }).join('');
  }

  var timer;
  qInput.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(function () { run(true); }, 180);
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); run(true); });

  var params = new URLSearchParams(location.search);
  if (params.get('b') && BOARDS.some(function (b) { return b[0] === params.get('b'); })) board = params.get('b');
  if (params.get('q')) qInput.value = params.get('q');
  buildChips();

  fetch('data/posts.json').then(function (r) { return r.json(); }).then(function (d) {
    data = d;
    run(false);
  }).catch(function () {
    info.textContent = '글 목록을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.';
  });
})();
