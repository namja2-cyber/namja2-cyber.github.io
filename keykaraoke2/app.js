(() => {
  const core = window.Karaoke2Core;
  if (!core) return;
  const {
    KEY_LABELS,
    buildApiRequestUrl,
    buildYouTubeSearchUrl,
    watchUrl,
    parseSearchResults,
    classifyApiError,
    readRecent,
    saveRecent,
    clearRecent,
    readApiKey,
    saveApiKey,
    clearApiKey,
  } = core;

  const byId = (id) => document.getElementById(id);
  const els = {
    form: byId('songSearch'),
    input: byId('songQuery'),
    toast: byId('toast'),
    playerMount: byId('playerMount'),
    idleOverlay: byId('playerIdle'),
    idleKeyHint: byId('idleKeyHint'),
    idleOpenSettings: byId('idleOpenSettings'),
    loadingOverlay: byId('playerLoading'),
    loadingText: byId('playerLoadingText'),
    errorOverlay: byId('playerError'),
    errorText: byId('playerErrorText'),
    errorLink: byId('playerErrorLink'),
    playerHint: byId('playerHint'),
    keySection: byId('keySection'),
    keyButtons: {
      original: byId('keyOriginal'),
      male: byId('keyMale'),
      female: byId('keyFemale'),
    },
    keyNotice: byId('keyNotice'),
    noticeText: byId('noticeText'),
    youtubeFallback: byId('youtubeFallback'),
    noticeOpenSettings: byId('noticeOpenSettings'),
    resultsSection: byId('resultsSection'),
    resultsMeta: byId('resultsMeta'),
    resultsList: byId('resultsList'),
    recentPanel: byId('recentPanel'),
    recentCount: byId('recentCount'),
    recentList: byId('recentList'),
    clearRecent: byId('clearRecent'),
    apiPanel: byId('apiKeyPanel'),
    apiSummaryBadge: byId('apiSummaryBadge'),
    apiStatus: byId('apiKeyStatus'),
    apiInput: byId('apiKeyInput'),
    toggleApiKey: byId('toggleApiKey'),
    saveApiKey: byId('saveApiKey'),
    clearApiKey: byId('clearApiKey'),
  };

  const PLAYER_HINT_TEXT = '재생이 바로 시작되지 않으면 영상 가운데 ▶를 한 번 눌러 주세요.';
  const PLAYBACK_BLOCKED_TEXT = '이 영상은 외부 재생이 막혀 있어요. 아래 다른 후보를 고르거나 유튜브에서 열어 주세요.';
  const NOTICE_MESSAGES = {
    noKey: 'API 키가 아직 없어요. YouTube 검색으로 열까요?',
    quota: 'YouTube 검색 한도(할당량)를 다 썼어요. 내일 다시 찾거나, 지금은 YouTube 검색으로 열어 주세요.',
    invalidKey: '저장된 API 키가 올바르지 않아요. API 키 설정에서 다시 확인하거나, YouTube 검색으로 열어 주세요.',
    network: '인터넷에 연결하지 못했어요. 잠시 뒤 다시 해 보거나 YouTube 검색으로 열어 주세요.',
    noResults: '알맞은 영상을 찾지 못했어요. 검색어를 바꿔 보거나 YouTube 검색으로 열어 보세요.',
    other: '검색 중 문제가 생겼어요. 잠시 뒤 다시 해 보거나 YouTube 검색으로 열어 주세요.',
  };

  const state = {
    apiKey: '',
    results: [],
    activeIndex: -1,
    activeKind: null,
    searchSeq: 0,
  };

  let player = null;
  let playerSeq = 0;
  let apiLoadPromise = null;
  let toastTimer = null;

  /* ---------------------------------------------------------------- 공통 UI */

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2600);
  }

  function showOverlay(name) {
    els.idleOverlay.hidden = name !== 'idle';
    els.loadingOverlay.hidden = name !== 'loading';
    els.errorOverlay.hidden = name !== 'error';
  }

  /* ------------------------------------------------------------ 영상 플레이어 */

  function destroyPlayer() {
    if (player && typeof player.destroy === 'function') {
      try { player.destroy(); } catch (_) { /* 이미 없어진 플레이어 */ }
    }
    player = null;
    els.playerMount.replaceChildren();
  }

  function resetPlayer() {
    playerSeq += 1;
    destroyPlayer();
    els.playerHint.hidden = true;
    els.loadingText.textContent = '영상을 찾고 있어요…';
    showOverlay('idle');
  }

  function loadYouTubeApi() {
    if (window.YT && typeof window.YT.Player === 'function') return Promise.resolve(window.YT);
    if (apiLoadPromise) return apiLoadPromise;
    apiLoadPromise = new Promise((resolve, reject) => {
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        if (ok) resolve(window.YT);
        else {
          apiLoadPromise = null;
          reject(new Error('YouTube IFrame API unavailable'));
        }
      };
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof previous === 'function') {
          try { previous(); } catch (_) { /* 이전 처리 함수 오류 무시 */ }
        }
        finish(true);
      };
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => finish(false);
      document.head.appendChild(script);
      window.setTimeout(() => {
        if (window.YT && typeof window.YT.Player === 'function') finish(true);
        else finish(false);
      }, 9000);
    });
    return apiLoadPromise;
  }

  function mountDirectEmbed(videoId) {
    destroyPlayer();
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&playsinline=1&rel=0`;
    iframe.title = 'YouTube 영상';
    iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
    iframe.setAttribute('allowfullscreen', '');
    els.playerMount.appendChild(iframe);
    showOverlay(null);
    els.playerHint.textContent = PLAYER_HINT_TEXT;
    els.playerHint.hidden = false;
  }

  function showPlaybackError() {
    els.errorText.textContent = PLAYBACK_BLOCKED_TEXT;
    els.playerHint.hidden = true;
    showOverlay('error');
    const activeItem = els.resultsList.querySelector('.result-item.is-active');
    if (activeItem) {
      activeItem.classList.add('is-blocked');
      const badge = activeItem.querySelector('.result-badge');
      if (badge) badge.textContent = '재생 불가';
    }
  }

  async function playVideo(videoId) {
    const seq = ++playerSeq;
    els.playerHint.hidden = true;
    els.errorText.textContent = PLAYBACK_BLOCKED_TEXT;
    els.errorLink.href = watchUrl(videoId);
    els.loadingText.textContent = '영상을 준비하고 있어요…';
    showOverlay('loading');
    updateResultHighlight();
    destroyPlayer();

    let YT;
    try {
      YT = await loadYouTubeApi();
    } catch (_) {
      if (seq !== playerSeq) return;
      mountDirectEmbed(videoId);
      return;
    }
    if (seq !== playerSeq) return;

    const host = document.createElement('div');
    els.playerMount.appendChild(host);
    try {
      player = new YT.Player(host, {
        width: '100%',
        height: '100%',
        videoId,
        playerVars: { autoplay: 1, playsinline: 1, rel: 0 },
        events: {
          onReady: (event) => {
            if (seq !== playerSeq) return;
            showOverlay(null);
            els.playerHint.textContent = PLAYER_HINT_TEXT;
            els.playerHint.hidden = false;
            try { event.target.playVideo(); } catch (_) { /* 재생 시도만 */ }
          },
          onStateChange: (event) => {
            if (seq !== playerSeq) return;
            if (event.data === 1 || event.data === 3) {
              showOverlay(null);
              els.playerHint.hidden = true;
            }
          },
          onError: (event) => {
            if (seq !== playerSeq) return;
            showPlaybackError(event.data);
          },
        },
      });
    } catch (_) {
      if (seq !== playerSeq) return;
      mountDirectEmbed(videoId);
    }
  }

  /* ------------------------------------------------------------ 키 버튼·안내 */

  function setActiveKey(kind) {
    state.activeKind = kind;
    Object.entries(els.keyButtons).forEach(([key, button]) => {
      const active = key === kind;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function setLoadingKey(kind, loading) {
    Object.entries(els.keyButtons).forEach(([key, button]) => {
      const busy = Boolean(loading) && key === kind;
      button.classList.toggle('is-loading', busy);
      if (busy) button.setAttribute('aria-busy', 'true');
      else button.removeAttribute('aria-busy');
    });
  }

  function clearKeyNotice() {
    els.keyNotice.hidden = true;
    delete els.keyNotice.dataset.type;
    els.noticeText.textContent = '';
  }

  function showKeyNotice(type, query, kind) {
    const message = NOTICE_MESSAGES[type] || NOTICE_MESSAGES.other;
    els.noticeText.textContent = message;
    els.keyNotice.dataset.type = type;
    if (query && kind) {
      els.youtubeFallback.href = buildYouTubeSearchUrl(kind, query);
      els.youtubeFallback.hidden = false;
    } else {
      els.youtubeFallback.hidden = true;
    }
    els.noticeOpenSettings.hidden = !(type === 'noKey' || type === 'invalidKey');
    els.keyNotice.hidden = false;
  }

  /* -------------------------------------------------------- 검색 결과 후보 */

  function updateResultHighlight() {
    els.resultsList.querySelectorAll('.result-item').forEach((item) => {
      const active = Number(item.dataset.index) === state.activeIndex;
      item.classList.toggle('is-active', active);
      item.classList.remove('is-blocked');
      const badge = item.querySelector('.result-badge');
      if (badge) badge.textContent = '재생 중';
      if (active) item.setAttribute('aria-current', 'true');
      else item.removeAttribute('aria-current');
    });
  }

  function clearResults() {
    state.results = [];
    state.activeIndex = -1;
    els.resultsList.replaceChildren();
    els.resultsMeta.textContent = '';
    els.resultsSection.hidden = true;
  }

  function selectResult(index) {
    const item = state.results[index];
    if (!item) return;
    state.activeIndex = index;
    playVideo(item.videoId);
  }

  function renderResults(results, kind) {
    state.results = results;
    state.activeIndex = 0;
    els.resultsList.replaceChildren();
    results.forEach((item, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'result-item';
      button.dataset.index = String(index);
      button.setAttribute('aria-label', `${item.title}${item.channel ? `, ${item.channel}` : ''} 재생`);

      const thumbWrap = document.createElement('span');
      thumbWrap.className = 'result-thumb';
      if (item.thumbnail) {
        const img = document.createElement('img');
        img.src = item.thumbnail;
        img.alt = '';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        thumbWrap.appendChild(img);
      } else {
        const note = document.createElement('span');
        note.textContent = '♪';
        note.setAttribute('aria-hidden', 'true');
        thumbWrap.appendChild(note);
      }

      const copy = document.createElement('span');
      copy.className = 'result-copy';
      const title = document.createElement('strong');
      title.className = 'result-title';
      title.textContent = item.title;
      const channel = document.createElement('span');
      channel.className = 'result-channel';
      channel.textContent = item.channel;
      copy.append(title, channel);

      const badge = document.createElement('span');
      badge.className = 'result-badge';
      badge.textContent = '재생 중';

      button.append(thumbWrap, copy, badge);
      button.addEventListener('click', () => selectResult(index));
      els.resultsList.appendChild(button);
    });
    els.resultsMeta.textContent = `${KEY_LABELS[kind]} · ${results.length}개`;
    els.resultsSection.hidden = false;
    updateResultHighlight();
  }

  /* --------------------------------------------------------------- 최근 곡 */

  function rememberRecent(query, kind) {
    try {
      saveRecent(window.localStorage, { query, kind });
    } catch (_) {
      showToast('브라우저에 최근 곡을 저장하지 못했어요.');
    }
    renderRecent();
  }

  function renderRecent() {
    let entries = [];
    try {
      entries = readRecent(window.localStorage);
    } catch (_) {
      entries = [];
    }
    els.recentList.replaceChildren();
    const hasEntries = entries.length > 0;
    els.recentPanel.hidden = !hasEntries;
    els.recentCount.textContent = hasEntries ? String(entries.length) : '';
    entries.forEach((entry) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'recent-item';
      button.setAttribute('aria-label', `${entry.query} ${KEY_LABELS[entry.kind]} 다시 찾기`);
      const queryLabel = document.createElement('strong');
      queryLabel.textContent = entry.query;
      const keyChip = document.createElement('span');
      keyChip.className = `recent-key ${entry.kind}`;
      keyChip.textContent = KEY_LABELS[entry.kind];
      button.append(queryLabel, keyChip);
      button.addEventListener('click', () => {
        els.input.value = entry.query;
        runSearch(entry.kind);
      });
      els.recentList.appendChild(button);
    });
  }

  /* ------------------------------------------------------------------ 검색 */

  async function runSearch(kind) {
    if (!KEY_LABELS[kind]) return;
    const query = els.input.value.trim();
    if (!query) {
      els.input.focus();
      showToast('먼저 곡 제목이나 가수를 입력해 주세요.');
      return;
    }
    els.input.value = query;
    rememberRecent(query, kind);
    setActiveKey(kind);
    clearKeyNotice();

    if (!state.apiKey) {
      clearResults();
      resetPlayer();
      showKeyNotice('noKey', query, kind);
      return;
    }

    const seq = ++state.searchSeq;
    clearResults();
    playerSeq += 1;
    destroyPlayer();
    els.loadingText.textContent = '영상을 찾고 있어요…';
    els.playerHint.hidden = true;
    showOverlay('loading');
    setLoadingKey(kind, true);

    let response = null;
    let data = null;
    try {
      response = await fetch(buildApiRequestUrl(kind, query, state.apiKey));
      try { data = await response.json(); } catch (_) { data = null; }
    } catch (_) {
      if (seq !== state.searchSeq) return;
      setLoadingKey(kind, false);
      resetPlayer();
      showKeyNotice('network', query, kind);
      showToast('인터넷 연결을 확인해 주세요.');
      return;
    }
    if (seq !== state.searchSeq) return;
    setLoadingKey(kind, false);

    if (!response.ok) {
      const type = classifyApiError(response.status, data);
      resetPlayer();
      showKeyNotice(type, query, kind);
      if (type === 'quota') showToast('YouTube 검색 할당량을 다 썼어요.');
      else if (type === 'invalidKey') showToast('API 키를 확인해 주세요.');
      return;
    }

    const results = parseSearchResults(data);
    if (!results.length) {
      resetPlayer();
      showKeyNotice('noResults', query, kind);
      return;
    }

    renderResults(results, kind);
    playVideo(results[0].videoId);
  }

  /* -------------------------------------------------------------- API 키 UI */

  function updateApiState() {
    const hasKey = Boolean(state.apiKey);
    els.apiStatus.textContent = hasKey
      ? 'API 키가 저장되어 있어요. 이 브라우저에만 보관됩니다.'
      : '아직 API 키가 없어요. 아래에 붙여 넣고 저장해 주세요.';
    els.apiStatus.classList.toggle('is-ready', hasKey);
    els.apiSummaryBadge.hidden = !hasKey;
    els.idleKeyHint.hidden = hasKey;
  }

  function loadApiKey() {
    try {
      state.apiKey = readApiKey(window.localStorage);
    } catch (_) {
      state.apiKey = '';
    }
    els.apiInput.value = state.apiKey;
    updateApiState();
  }

  function openApiSettings() {
    els.apiPanel.open = true;
    els.apiPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      try { els.apiInput.focus({ preventScroll: true }); } catch (_) { try { els.apiInput.focus(); } catch (__) { /* 무시 */ } }
    }, 260);
  }

  /* ------------------------------------------------------------- 이벤트 연결 */

  els.form.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = els.input.value.trim();
    if (!query) {
      els.input.focus();
      showToast('먼저 곡 제목이나 가수를 입력해 주세요.');
      return;
    }
    els.input.value = query;
    els.keySection.classList.remove('is-prompting');
    void els.keySection.offsetWidth;
    els.keySection.classList.add('is-prompting');
    els.keySection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    showToast('원곡 키 · 남자키 · 여자키 중 하나를 눌러 주세요.');
  });

  els.input.addEventListener('input', () => {
    els.keySection.classList.remove('is-prompting');
  });

  els.keySection.addEventListener('animationend', () => {
    els.keySection.classList.remove('is-prompting');
  });

  Object.entries(els.keyButtons).forEach(([kind, button]) => {
    button.addEventListener('click', () => runSearch(kind));
  });

  els.clearRecent.addEventListener('click', () => {
    try {
      clearRecent(window.localStorage);
      renderRecent();
      showToast('최근 곡 기록을 지웠어요.');
    } catch (_) {
      showToast('기록을 지우지 못했어요.');
    }
  });

  els.idleOpenSettings.addEventListener('click', openApiSettings);
  els.noticeOpenSettings.addEventListener('click', openApiSettings);

  els.toggleApiKey.addEventListener('click', () => {
    const showing = els.apiInput.type === 'text';
    els.apiInput.type = showing ? 'password' : 'text';
    els.toggleApiKey.textContent = showing ? '보기' : '숨기기';
    els.toggleApiKey.setAttribute('aria-label', showing ? 'API 키 보기' : 'API 키 숨기기');
    els.toggleApiKey.setAttribute('aria-pressed', showing ? 'false' : 'true');
  });

  els.saveApiKey.addEventListener('click', () => {
    const value = els.apiInput.value.trim();
    if (!value) {
      showToast('API 키를 입력해 주세요.');
      els.apiInput.focus();
      return;
    }
    try {
      state.apiKey = saveApiKey(window.localStorage, value);
    } catch (_) {
      showToast('브라우저에 API 키를 저장하지 못했어요.');
      return;
    }
    els.apiInput.value = state.apiKey;
    updateApiState();
    if (els.keyNotice.dataset.type === 'noKey' || els.keyNotice.dataset.type === 'invalidKey') {
      clearKeyNotice();
    }
    showToast('API 키를 이 브라우저에 저장했어요.');
  });

  els.clearApiKey.addEventListener('click', () => {
    if (!state.apiKey) {
      showToast('지울 API 키가 없어요.');
      return;
    }
    try {
      clearApiKey(window.localStorage);
    } catch (_) {
      showToast('API 키를 지우지 못했어요.');
      return;
    }
    state.apiKey = '';
    els.apiInput.value = '';
    updateApiState();
    showToast('저장된 API 키를 지웠어요.');
  });

  /* ------------------------------------------------------------------ 시작 */

  loadApiKey();
  renderRecent();
  resetPlayer();
})();
