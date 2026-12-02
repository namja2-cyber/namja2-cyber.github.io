/* 생활의 단편 — 손님 인사(방명록) */
(function () {
  var API = (window.GB_API || '').replace(/\/$/, '');
  var PAGE = 20;
  var state = { offset: 0, total: 0, loaded: 0, quiz: null, busy: false };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function when(ts) {
    var d = new Date(Number(ts));
    if (isNaN(d.getTime())) return '';
    var diff = Date.now() - d.getTime();
    if (diff < 60 * 1000) return '방금';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + '분 전';
    if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + '시간 전';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate());
  }

  function msg(text, kind) {
    var el = $('gb-msg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'gb-msg' + (kind ? ' ' + kind : '');
  }

  var listMsgTimer = null;
  function listMsg(text) {
    var el = $('gb-list-msg');
    if (!el) return;
    el.textContent = text || '';
    if (listMsgTimer) clearTimeout(listMsgTimer);
    if (text) listMsgTimer = setTimeout(function () { el.textContent = ''; }, 5000);
  }

  function itemHtml(it) {
    return '<li class="gb-item" data-id="' + esc(it.id) + '">' +
      '<div class="gb-who"><b>' + esc(it.name) + '</b><span class="gb-when">' + esc(when(it.at)) + '</span>' +
      '<button type="button" class="gb-del-open" data-id="' + esc(it.id) + '">지우기</button></div>' +
      '<p class="gb-text">' + esc(it.text) + '</p>' +
      '<div class="gb-del" hidden>' +
        '<label class="gb-sr" for="dpw-' + esc(it.id) + '">글 비밀번호</label>' +
        '<input id="dpw-' + esc(it.id) + '" class="gb-del-pw" type="password" inputmode="numeric" maxlength="20" placeholder="글 비밀번호" autocomplete="off">' +
        '<button type="button" class="gb-del-go" data-id="' + esc(it.id) + '">지우기</button>' +
        '<button type="button" class="gb-del-no" data-id="' + esc(it.id) + '">그만</button>' +
        '<span class="gb-del-msg" aria-live="polite"></span>' +
      '</div>' +
      '</li>';
  }

  function render(list, append) {
    var ul = $('gb-list');
    if (!ul) return;
    var html = list.map(itemHtml).join('');
    if (append) ul.insertAdjacentHTML('beforeend', html);
    else ul.innerHTML = html;
    state.loaded += list.length;

    var empty = $('gb-empty');
    if (empty) empty.hidden = state.total > 0;
    var more = $('gb-more');
    if (more) more.hidden = state.loaded >= state.total;
    var count = $('gb-count');
    if (count) count.textContent = state.total ? state.total + '개의 인사' : '';
  }

  function setQuiz(q) {
    state.quiz = q;
    var qEl = $('gb-quiz-q');
    if (qEl) qEl.textContent = q ? q.q : '';
  }

  function fetchQuiz() {
    if (!API) return;
    fetch(API + '/api/quiz', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (d && d.ok) setQuiz({ q: d.q, token: d.token }); })
      .catch(function () { setQuiz(null); });
  }

  function fetchList(append) {
    if (!API) return;
    var offset = append ? state.loaded : 0;
    var btn = $('gb-more');
    if (btn) btn.disabled = true;
    fetch(API + '/api/guestbook?offset=' + offset + '&limit=' + PAGE, { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) throw new Error(d && d.error ? d.error : '목록을 불러오지 못했습니다.');
        state.total = d.total || 0;
        if (!append) state.loaded = 0;
        render(d.items || [], append);
        if (btn) btn.disabled = false;
      })
      .catch(function (e) {
        var ul = $('gb-list');
        if (ul && !append) {
          ul.innerHTML = '<li class="gb-fail">인사를 불러오지 못했습니다. 잠시 뒤에 새로고침해 주세요.</li>';
        }
        if (btn) btn.disabled = false;
      });
  }

  function resetForm() {
    $('gb-name').value = '';
    $('gb-pw').value = '';
    $('gb-message').value = '';
    $('gb-answer').value = '';
    var cnt = $('gb-message-count');
    if (cnt) cnt.textContent = '0 / 500';
    fetchQuiz();
  }

  function onSubmit(ev) {
    ev.preventDefault();
    if (state.busy) return;
    var name = $('gb-name').value.trim();
    var pw = $('gb-pw').value;
    var message = $('gb-message').value.trim();
    var answer = $('gb-answer').value.trim();
    var trap = $('gb-website') ? $('gb-website').value : '';

    if (!name) { msg('이름(닉네임)을 적어 주세요.', 'err'); $('gb-name').focus(); return; }
    if (!message) { msg('인사말을 적어 주세요.', 'err'); $('gb-message').focus(); return; }
    if (pw.length < 4) { msg('비밀번호는 4자 이상으로 정해 주세요. (나중에 글을 지울 때 씁니다)', 'err'); $('gb-pw').focus(); return; }
    if (!answer) { msg('아래 퀴즈의 답을 적어 주세요.', 'err'); $('gb-answer').focus(); return; }
    if (!state.quiz) { msg('퀴즈를 불러오는 중입니다. 잠시 뒤 다시 눌러 주세요.', 'err'); return; }

    state.busy = true;
    var btn = $('gb-submit');
    btn.disabled = true;
    msg('남기는 중입니다…', 'ing');

    fetch(API + '/api/guestbook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name, pw: pw, message: message, answer: answer,
        quiz: state.quiz.token, website: trap
      })
    })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        state.busy = false;
        btn.disabled = false;
        if (!d || !d.ok) {
          msg((d && d.error) || '남기지 못했습니다. 잠시 뒤 다시 해 주세요.', 'err');
          if (d && d.code === 'quiz') fetchQuiz();
          return;
        }
        msg('인사를 남겼습니다. 고맙습니다.', 'ok');
        resetForm();
        var ul = $('gb-list');
        if (ul && d.item) ul.insertAdjacentHTML('afterbegin', itemHtml(d.item));
        state.total += 1;
        state.loaded += 1;
        var empty = $('gb-empty');
        if (empty) empty.hidden = true;
        var count = $('gb-count');
        if (count) count.textContent = state.total + '개의 인사';
        if (btn) btn.disabled = false;
      })
      .catch(function () {
        state.busy = false;
        btn.disabled = false;
        msg('연결이 잠시 끊겼습니다. 다시 눌러 주세요.', 'err');
      });
  }

  function onListClick(ev) {
    var t = ev.target;
    if (!t || !t.classList) return;
    var id = t.getAttribute('data-id');
    if (t.classList.contains('gb-del-open')) {
      var box = t.closest('.gb-item').querySelector('.gb-del');
      box.hidden = false;
      var inp = box.querySelector('.gb-del-pw');
      if (inp) inp.focus();
      return;
    }
    if (t.classList.contains('gb-del-no')) {
      t.closest('.gb-del').hidden = true;
      var i2 = t.closest('.gb-del').querySelector('.gb-del-pw');
      if (i2) i2.value = '';
      return;
    }
    if (t.classList.contains('gb-del-go')) {
      var box2 = t.closest('.gb-del');
      var pw = box2.querySelector('.gb-del-pw').value;
      var note = box2.querySelector('.gb-del-msg');
      if (!pw) { note.textContent = '비밀번호를 적어 주세요.'; return; }
      t.disabled = true;
      note.textContent = '지우는 중…';
      fetch(API + '/api/guestbook/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: id, pw: pw })
      })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          t.disabled = false;
          if (d && d.ok) {
            var li = t.closest('.gb-item');
            if (li) li.remove();
            state.total = Math.max(0, state.total - 1);
            state.loaded = Math.max(0, state.loaded - 1);
            var count = $('gb-count');
            if (count) count.textContent = state.total ? state.total + '개의 인사' : '';
            var empty = $('gb-empty');
            if (empty) empty.hidden = state.total > 0;
            listMsg('글을 지웠습니다.');
          } else {
            note.textContent = (d && d.error) || '지우지 못했습니다.';
          }
        })
        .catch(function () {
          t.disabled = false;
          note.textContent = '연결이 끊겼습니다. 다시 해 주세요.';
        });
    }
  }

  function init() {
    var form = $('gb-form');
    if (form) form.addEventListener('submit', onSubmit);
    var list = $('gb-list');
    if (list) list.addEventListener('click', onListClick);
    var more = $('gb-more');
    if (more) more.addEventListener('click', function () { fetchList(true); });
    var cnt = $('gb-message-count');
    var ta = $('gb-message');
    if (cnt && ta) {
      var upd = function () { cnt.textContent = ta.value.length + ' / 500'; };
      ta.addEventListener('input', upd); upd();
    }
    // 첫 화면에서는 남의 글의 비밀번호 칸을 감춘다 (hidden 속성이 CSS display 에 지지 않도록)
    fetchQuiz();
    fetchList(false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
