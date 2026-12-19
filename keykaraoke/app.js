(() => {
  const { buildSearchUrl, parseVideoId, readRecentSearches, saveRecentSearch, clearRecentSearches } = window.KaraokeCore;
  const queryInput = document.getElementById('songQuery');
  const searchForm = document.getElementById('songSearch');
  const videoForm = document.getElementById('videoForm');
  const videoInput = document.getElementById('videoUrl');
  const status = document.getElementById('playerStatus');
  const placeholder = document.getElementById('playerPlaceholder');
  const playerNode = document.getElementById('player');
  const toast = document.getElementById('toast');
  const recentPanel = document.getElementById('recentPanel');
  const recentCount = document.getElementById('recentCount');
  const recentList = document.getElementById('recentList');
  const clearRecentButton = document.getElementById('clearRecent');
  const searchModeButtons = [...document.querySelectorAll('.search-mode-button')];
  const searchLinks = {
    original: document.getElementById('searchOriginal'),
    male: document.getElementById('searchMale'),
    female: document.getElementById('searchFemale'),
  };
  const speedButtons = [...document.querySelectorAll('.speed-button')];
  const searchSuffix = {
    original: '노래방 MR 원곡 원키',
    male: '노래방 MR 남자키',
    female: '노래방 MR 여자키',
  };
  const labels = { original: '원곡 키', male: '남자키', female: '여자키' };
  let player = null;
  let apiReady = false;
  let pendingVideoId = null;
  let toastTimer = null;
  let selectedSpeed = 1;
  let searchMode = 'song';

  function setSearchMode(mode) {
    searchMode = mode;
    searchModeButtons.forEach((button) => {
      const selected = button.dataset.searchMode === mode;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    queryInput.placeholder = mode === 'artist' ? '가수 이름을 입력해요' : '곡 제목을 입력해요';
    queryInput.setAttribute('aria-label', mode === 'artist' ? '가수 이름' : '곡 제목');
  }

  function updateSearches(query) {
    const cleaned = query.trim();
    Object.entries(searchLinks).forEach(([kind, link]) => {
      link.href = buildSearchUrl(kind, cleaned);
    });
  }

  function renderRecentSearches() {
    let entries = [];
    try {
      entries = readRecentSearches(window.localStorage);
    } catch (_) {
      entries = [];
    }
    recentList.replaceChildren();
    recentPanel.hidden = entries.length === 0;
    recentCount.textContent = entries.length ? `${entries.length}` : '';
    entries.forEach((entry) => {
      const link = document.createElement('a');
      link.className = 'recent-item';
      link.href = buildSearchUrl(entry.kind, entry.query);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', `${entry.query}, ${labels[entry.kind]} YouTube 검색 다시 열기`);
      const queryLabel = document.createElement('strong');
      queryLabel.textContent = entry.query;
      const detail = document.createElement('span');
      detail.textContent = `${entry.searchMode === 'artist' ? '가수' : '곡'} · ${labels[entry.kind]}`;
      link.append(queryLabel, detail);
      recentList.append(link);
    });
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
  }


  function loadVideo(videoId) {
    if (!apiReady) {
      pendingVideoId = videoId;
      status.textContent = 'YouTube 플레이어를 준비하고 있어요…';
      return;
    }
    placeholder.classList.add('hidden');
    status.textContent = 'YouTube 영상을 불러왔어요. 재생을 시작해 보세요.';
    if (player && typeof player.loadVideoById === 'function') {
      player.loadVideoById(videoId);
      return;
    }
    playerNode.innerHTML = '';
    player = new window.YT.Player(playerNode, {
      videoId,
      playerVars: {
        playsinline: 1,
        rel: 0,
        modestbranding: 1,
        origin: window.location.origin,
      },
      events: {
        onReady: (event) => {
          apiReady = true;
          event.target.setPlaybackRate(selectedSpeed);
          setSpeedState(selectedSpeed);
          status.textContent = '재생 준비가 끝났어요. 영상의 재생 버튼을 눌러주세요.';
          if (pendingVideoId && pendingVideoId !== videoId) {
            const nextId = pendingVideoId;
            pendingVideoId = null;
            loadVideo(nextId);
          }
        },
        onStateChange: (event) => {
          if (event.data === window.YT.PlayerState.PLAYING) {
            const availableRates = player?.getAvailablePlaybackRates?.() || [];
            if (availableRates.includes(selectedSpeed)) player.setPlaybackRate(selectedSpeed);
            status.textContent = '재생 중 · 아래에서 빠르기를 바꿀 수 있어요.';
          }
          if (event.data === window.YT.PlayerState.PAUSED) status.textContent = '일시정지했어요.';
          if (event.data === window.YT.PlayerState.ENDED) status.textContent = '한 곡 끝! 다른 버전도 찾아볼까요?';
        },
        onError: (event) => {
          const messages = {
            2: '영상 주소를 확인할 수 없어요. 링크나 영상 ID를 다시 확인해 주세요.',
            5: '이 영상은 임베드 재생이 지원되지 않아요. YouTube에서 직접 재생해 주세요.',
            100: '영상을 찾을 수 없거나 비공개 영상이에요.',
            101: '이 영상은 앱 내 재생을 허용하지 않아요. 다른 영상을 골라주세요.',
            150: '이 영상은 앱 내 재생을 허용하지 않아요. 다른 영상을 골라주세요.',
            153: 'YouTube가 재생 요청을 확인하지 못했어요. 페이지를 새로고침한 뒤 다시 시도해 주세요.',
          };
          status.textContent = messages[event.data] || '영상을 재생할 수 없어요. 다른 YouTube 영상을 선택해 주세요.';
          showToast(status.textContent);
        },
      },
    });
  }

  function setSpeedState(rate) {
    speedButtons.forEach((button) => {
      const selected = Number(button.dataset.rate) === Number(rate);
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }

  function loadYouTubeApi() {
    if (window.YT && window.YT.Player) {
      apiReady = true;
      if (pendingVideoId) {
        const id = pendingVideoId;
        pendingVideoId = null;
        loadVideo(id);
      }
      return;
    }
    const existing = document.querySelector('script[data-youtube-iframe-api]');
    if (existing) return;
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.dataset.youtubeIframeApi = 'true';
    script.onerror = () => {
      status.textContent = 'YouTube 플레이어를 불러오지 못했어요. 네트워크를 확인해 주세요.';
    };
    document.head.appendChild(script);
  }

  window.onYouTubeIframeAPIReady = () => {
    apiReady = true;
    if (pendingVideoId) {
      const id = pendingVideoId;
      pendingVideoId = null;
      loadVideo(id);
    }
  };

  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = queryInput.value.trim();
    if (!query) {
      updateSearches('');
      queryInput.focus();
      return;
    }
    updateSearches(query, true);
    document.querySelector('.key-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  queryInput.addEventListener('input', () => updateSearches(queryInput.value));

  searchModeButtons.forEach((button) => {
    button.addEventListener('click', () => {
      setSearchMode(button.dataset.searchMode);
      queryInput.focus();
    });
  });

  Object.entries(searchLinks).forEach(([kind, link]) => {
    link.addEventListener('click', (event) => {
      const query = queryInput.value.trim();
      if (!query) {
        event.preventDefault();
        updateSearches('');
        queryInput.focus();
        showToast('먼저 곡 제목이나 가수를 입력해 주세요.');
        return;
      }
      link.href = buildSearchUrl(kind, query);
      try {
        saveRecentSearch(window.localStorage, { query, searchMode, kind });
        renderRecentSearches();
      } catch (_) {
        showToast('브라우저에서 최근 곡을 저장할 수 없어요.');
      }
      status.textContent = `${labels[kind]} 검색 결과에서 영상을 고른 뒤 링크를 붙여넣어 주세요.`;
    });
  });

  videoForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const videoId = parseVideoId(videoInput.value);
    if (!videoId) {
      status.textContent = '올바른 YouTube 영상 링크 또는 11자리 영상 ID를 입력해 주세요.';
      showToast('YouTube 링크를 다시 확인해 주세요.');
      videoInput.focus();
      return;
    }
    loadVideo(videoId);
    loadYouTubeApi();
  });

  speedButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const rate = Number(button.dataset.rate);
      if (!player || typeof player.setPlaybackRate !== 'function') {
        selectedSpeed = rate;
        setSpeedState(rate);
        status.textContent = `영상이 준비되면 ${rate}× 속도로 재생하도록 설정했어요.`;
        showToast(`영상 로드 후 ${rate}× 적용`);
        return;
      }
      const availableRates = player.getAvailablePlaybackRates?.() || [];
      if (availableRates.length && !availableRates.includes(rate)) {
        status.textContent = `이 영상은 ${rate}× 속도를 지원하지 않아요. 다른 배속을 골라주세요.`;
        showToast('이 영상에서 지원하지 않는 속도예요.');
        return;
      }
      player.setPlaybackRate(rate);
      selectedSpeed = rate;
      setSpeedState(rate);
      const label = `${rate}×`;
      status.textContent = `재생 속도를 ${label}로 설정했어요.`;
      showToast(`빠르기 ${label} 설정`);
    });
  });

  clearRecentButton.addEventListener('click', () => {
    try {
      clearRecentSearches(window.localStorage);
      renderRecentSearches();
      showToast('최근 곡 기록을 지웠어요.');
    } catch (_) {
      showToast('기록을 지우지 못했어요.');
    }
  });

  setSearchMode(searchMode);
  updateSearches('');
  renderRecentSearches();
  loadYouTubeApi();
})();
