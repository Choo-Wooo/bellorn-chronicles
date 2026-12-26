(() => {
  'use strict';

  const { towns, tracks } = window.BELLORN_OST;
  const $ = id => document.getElementById(id);
  const audio = $('audio');
  const dialog = $('lightbox');
  const baseDir = new URL('./', location.href);
  const ostTitle = document.title;
  const art = id => new URL(`media/ost/art/${id}.jpg`, baseDir).href;
  const src = track => new URL(`media/ost/tracks/${track.file}`, baseDir).href;
  const townFor = id => towns.find(t => t.id === id);
  const pad = n => String(n).padStart(2, '0');
  const time = seconds => pad(Math.floor(seconds / 60)) + ':' + pad(Math.floor(seconds % 60));
  const coords = town => 'XYZ  ' + town.xyz.join(' / ');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const icons = {
    play: '<path fill="currentColor" d="M6 4v16l14-8z"/>',
    pause: '<path stroke-width="4" d="M8 5v14M16 5v14"/>',
    prev: '<path fill="currentColor" d="M19 5v14L7 12z"/><path stroke-width="2.5" d="M5 5v14"/>',
    next: '<path fill="currentColor" d="M5 5v14l12-7z"/><path stroke-width="2.5" d="M19 5v14"/>',
    repeat: '<path d="M3 11V9a4 4 0 014-4h13m-3-3 3 3-3 3m4 5v2a4 4 0 01-4 4H4m3 3-3-3 3-3"/>',
    one: '<path d="M3 11V9a4 4 0 014-4h13m-3-3 3 3-3 3m4 5v2a4 4 0 01-4 4H4m3 3-3-3 3-3m3-6 2-1v6"/>',
    shuffle: '<path d="M3 6h2c5 0 8 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3-1 5-3.5M14 9c2-2.5 3-3 5-3h2m-3-3 3 3-3 3"/>',
    volume: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q6 7 0 14"/>',
    muted: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6M22 9l-6 6"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
    expand: '<path d="M9 4H4v5m11-5h5v5M9 20H4v-5m16 0v5h-5"/>',
    close: '<path d="M5 5l14 14M19 5 5 19"/>',
    up: '<path d="m5 14 7-7 7 7"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M6 12a6 6 0 016-6m0 12a6 6 0 006-6"/>',
    rain: '<path d="M6 14a4.5 4.5 0 01.5-9 6 6 0 0111 2A3.5 3.5 0 0118 14zM8 17l-1 3m6-3-1 4m6-4-1 3"/>',
    sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  };
  function icon(name) {
    return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
  }
  function iconButton(button, name, label) {
    button.innerHTML = icon(name);
    button.title = label;
    button.setAttribute('aria-label', label);
  }
  const total = Math.round(tracks.reduce((sum, track) => sum + track.duration, 0));
  $('runtime').textContent = Math.floor(total / 3600) + ':' + time(total % 3600);
  document.querySelectorAll('[data-icon]').forEach(node => {
    node.insertAdjacentHTML('afterbegin', icon(node.dataset.icon));
    if (node.ariaLabel) node.title = node.ariaLabel;
  });
  $('main-download').href = src(tracks[0]);
  $('main-play').querySelector('.time').textContent = time(tracks[0].duration);

  // The gallery and the player share one audio element, one selected track and one queue.
  let current = tracks[0];
  let shuffle = false, repeat = 0;
  let queue = tracks.slice();
  function resetQueue() {
    queue = tracks.slice();
    if (!shuffle) return;
    queue.splice(queue.indexOf(current), 1);
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    queue.unshift(current);
  }

  function trackButton(track) {
    const clear = track.weather === 'clear';
    return `<button type="button" data-track="${track.number}" aria-pressed="false">
      ${icon(clear ? 'play' : 'rain')} ${clear ? '맑음' : '비 (Rain)'}
      <span class="time">${time(track.duration)}</span>
      <span class="equalizer" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    </button>`;
  }
  $('towns').innerHTML = towns.map(town => {
    const pair = tracks.filter(t => t.id === town.id);
    return `<article class="town" data-town="${town.id}" data-region="${town.region}">
      <button class="artwork thumbnail" type="button" aria-haspopup="dialog" aria-label="${town.name} 일러스트 크게 보기">
        <img width="1280" height="720" src="${art(town.id)}" alt="${town.name} 전경">
        <span class="expand">${icon('expand')}</span>
      </button>
      <div class="details">
        <div class="town-name"><h3>${town.name}</h3><span lang="en">${town.en}</span></div>
        <p class="subtitle">${town.subtitle}</p>
        <p class="coordinates">${coords(town)}</p>
        <p class="note">${town.note}</p>
        <div class="pair">${pair.map(trackButton).join('')}</div>
      </div>
    </article>`;
  }).join('');

  const cards = [...document.querySelectorAll('.town')];
  const buttons = [...document.querySelectorAll('[data-track]')];
  $('regions').addEventListener('click', event => {
    const tab = event.target.closest('button');
    if (!tab) return;
    const region = tab.dataset.region;
    for (const button of $('regions').children) button.setAttribute('aria-pressed', button === tab);
    for (const card of cards) card.hidden = region !== '0' && card.dataset.region !== region;
  });

  function openArt(id) {
    const label = townFor(id)?.name || tracks[0].title;
    $('art-title').textContent = label;
    const image = dialog.querySelector('img');
    image.src = art(id);
    image.alt = label + ' 컨셉 아트';
    dialog.showModal();
  }
  $('stage').onclick = () => openArt(current.id);
  cards.forEach(card => {
    card.querySelector('.thumbnail').onclick = () => openArt(card.dataset.town);
  });
  $('close').onclick = () => dialog.close();
  dialog.onclick = event => {
    if (event.target === dialog || event.target.tagName === 'IMG') dialog.close();
  };

  const stage = $('stage');
  let artVersion = 0;
  function switchArt(id) {
    const version = ++artVersion;
    const image = stage.querySelector('img');
    if (image.src === art(id)) return;
    const next = new Image(1280, 720);
    next.alt = (townFor(id)?.name || '메인 테마') + ' 컨셉 아트';
    next.onload = () => {
      if (version !== artVersion) return;
      stage.prepend(next);
      if (!reduced.matches) next.animate([{opacity: 0}, {opacity: 1}], {duration: 560});
      const remove = () => image.remove();
      if (reduced.matches) remove();
      else setTimeout(remove, 580);
    };
    next.src = art(id);
  }

  function fill(input) {
    input.style.setProperty('--fill', (100 * input.valueAsNumber / Number(input.max)) + '%');
  }
  function updateMediaPosition() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    const duration = Number.isFinite(audio.duration) ? audio.duration : current.duration;
    if (!Number.isFinite(duration) || duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: audio.playbackRate || 1,
        position: Math.min(audio.currentTime || 0, duration),
      });
    } catch {}
  }
  function updateMediaSession() {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    const town = townFor(current.id);
    const rainy = current.weather === 'rain';
    const label = town ? town.name + (rainy ? ' (Rain)' : '') : 'Wings over the Kingdom';
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: label,
        artist: 'WoochanChoo',
        album: 'Bellorn Chronicles OST',
        artwork: [{ src: art(current.id), sizes: '1280x720', type: 'image/jpeg' }],
      });
      navigator.mediaSession.playbackState = audio.paused ? 'paused' : 'playing';
    } catch {}
    updateMediaPosition();
  }
  function updateTime() {
    const duration = Number.isFinite(audio.duration) ? audio.duration : current.duration;
    $('seek').max = duration;
    $('seek').value = audio.currentTime;
    fill($('seek'));
    $('mini-progress').style.setProperty('--progress', (duration > 0 ? Math.min(100, 100 * audio.currentTime / duration) : 0) + '%');
    $('elapsed').textContent = time(audio.currentTime);
    $('duration').textContent = time(duration);
    $('seek').setAttribute('aria-valuetext', time(audio.currentTime) + ' / ' + time(duration));
  }
  function updateTrack() {
    const town = townFor(current.id);
    const rainy = current.weather === 'rain';
    switchArt(current.id);
    stage.setAttribute('aria-label', (town?.name || '메인 테마') + ' 일러스트 크게 보기');
    $('number').textContent = pad(current.number);
    $('title').lang = town ? 'ko' : 'en';
    $('title').textContent = town ? town.name + (rainy ? ' (Rain)' : '') : 'Wings over the Kingdom';
    $('title').title = current.title;
    $('location').textContent = town ? town.en + ' · ' + town.subtitle : '메인 테마 · Main Theme';
    $('position').hidden = !town;
    $('position').textContent = town ? coords(town) : '';
    $('weather').hidden = !town;
    for (const button of $('weather').children) {
      button.setAttribute('aria-pressed', button.dataset.weather === current.weather);
    }
    $('download').href = src(current);
    $('download').setAttribute('aria-label', current.title + ' MP3 다운로드');
    $('mini-title').textContent = town ? town.name + (rainy ? ' · 비' : ' · 맑음') : 'Wings over the Kingdom';
    $('mini-weather').hidden = !town;
    iconButton($('mini-weather'), rainy ? 'sun' : 'rain', rainy ? '맑음으로 전환' : '비로 전환');
    cards.forEach(card => card.classList.toggle('selected', card.dataset.town === current.id));
    buttons.forEach(button => {
      const active = Number(button.dataset.track) === current.number;
      button.setAttribute('aria-pressed', active);
      if (active) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
    updateTime();
    updateMediaSession();
  }

  let above = false, started = false, browsing = false;
  let pageFrame = null, currentFrameUrl = '', historyBootstrapped = false;
  function updateMini() {
    $('mini').hidden = !started || (!above && !browsing);
    const ret = $('return');
    const iconSlot = ret.querySelector('span:first-child');
    if (browsing) {
      ret.title = '사운드트랙으로 돌아가기';
      ret.setAttribute('aria-label', '사운드트랙 페이지로 돌아가기');
      iconSlot.innerHTML = icon('disc');
    } else {
      ret.title = '플레이어로 이동';
      ret.removeAttribute('aria-label');
      iconSlot.innerHTML = icon('up');
    }
  }
  new IntersectionObserver(([entry]) => {
    above = !entry.isIntersecting && entry.boundingClientRect.top < 0;
    updateMini();
  }, { rootMargin: '-70px 0px 0px' }).observe($('player'));

  function syncPlayback() {
    const playing = !audio.paused;
    const label = playing ? '일시정지' : '재생';
    const shape = playing ? 'pause' : 'play';
    document.body.classList.toggle('playing', playing);
    iconButton($('play'), shape, label);
    iconButton($('mini-play'), shape, label);
    $('main-play').querySelector('.preview span').innerHTML = icon(current === tracks[0] ? shape : 'play');
    buttons.forEach(button => {
      const track = tracks[Number(button.dataset.track) - 1];
      const action = track === current ? label : '재생';
      const name = townFor(track.id)?.name || '메인 테마';
      const weather = {main: '', clear: ' 맑음', rain: ' 비 (Rain)'}[track.weather];
      button.setAttribute('aria-label', name + weather + ' ' + action + ' ' + time(track.duration));
    });
    updateMini();
    updateMediaSession();
    drawSpectrum();
  }

  function fail() {
    $('error').textContent = '재생할 수 없습니다. 다시 재생하거나 MP3를 내려받아 주세요.';
    $('error').hidden = false;
    syncPlayback();
  }
  function start() {
    started = true;
    $('error').hidden = true;
    setupAudio();
    if (audio.error) audio.load();
    audio.play().catch(error => {
      if (error.name !== 'AbortError') fail();
    });
  }
  function toggle() {
    if (audio.paused) start();
    else audio.pause();
  }
  function select(track, fromQueue = false) {
    if (current !== track) {
      current = track;
      if (!fromQueue && shuffle) resetQueue();
      audio.src = src(track);
      updateTrack();
    } else if (audio.ended) {
      audio.currentTime = 0;
    }
    start();
  }
  function move(step, automatic = false) {
    const next = queue.indexOf(current) + step;
    if (automatic && repeat === 2) return select(current, true);
    if (automatic && next === queue.length && !repeat) return syncPlayback();
    select(queue[(next + queue.length) % queue.length], true);
  }
  buttons.forEach(button => {
    const track = tracks[Number(button.dataset.track) - 1];
    button.onclick = () => track === current ? toggle() : select(track);
  });
  function setWeather(weather) {
    select(tracks.find(track => track.id === current.id && track.weather === weather));
  }
  for (const button of $('weather').children) button.onclick = () => setWeather(button.dataset.weather);
  $('mini-weather').onclick = () => setWeather(current.weather === 'rain' ? 'clear' : 'rain');
  $('mini-play').onclick = $('play').onclick = toggle;
  $('mini-next').onclick = $('next').onclick = () => move(1);
  $('prev').onclick = () => move(-1);
  $('shuffle').onclick = () => {
    shuffle = !shuffle;
    $('shuffle').setAttribute('aria-pressed', shuffle);
    resetQueue();
  };
  $('repeat').onclick = () => {
    repeat = (repeat + 1) % 3;
    $('repeat').setAttribute('aria-pressed', repeat > 0);
    iconButton($('repeat'), repeat === 2 ? 'one' : 'repeat', ['반복 꺼짐', '전체 반복', '한 곡 반복'][repeat]);
  };
  audio.onended = () => move(1, true);
  audio.onplay = audio.onpause = syncPlayback;
  audio.ontimeupdate = audio.onloadedmetadata = updateTime;
  audio.onerror = fail;
  function seek(seconds) {
    audio.currentTime = Math.max(0, Math.min(current.duration, seconds));
    updateTime();
    updateMediaPosition();
  }
  $('seek').oninput = () => seek($('seek').valueAsNumber);
  function updateVolume() {
    const silent = audio.muted || audio.volume === 0;
    iconButton($('mute'), silent ? 'muted' : 'volume', silent ? '소리 켜기' : '음소거');
    $('mute').setAttribute('aria-pressed', silent);
    $('volume').value = silent ? 0 : audio.volume;
    fill($('volume'));
  }
  $('volume').oninput = () => {
    audio.muted = false;
    audio.volume = $('volume').valueAsNumber;
    updateVolume();
  };
  $('mute').onclick = () => {
    if (!audio.volume) {
      audio.volume = 0.8;
      audio.muted = false;
    } else audio.muted = !audio.muted;
    updateVolume();
  };
  document.addEventListener('keydown', event => {
    if (browsing || dialog.open || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.matches('input, textarea, select, [contenteditable]')) return;
    if (event.code === 'Space') {
      if (event.target.matches('button:focus-visible, a:focus-visible')) return;
      if (!event.repeat) toggle();
    } else if (event.key === 'ArrowRight') seek(audio.currentTime + 10);
    else if (event.key === 'ArrowLeft') seek(audio.currentTime - 10);
    else if (event.code === 'KeyM') $('mute').click();
    else return;
    event.preventDefault();
  });

  // Keep native playback available on file: URLs and when Web Audio is suspended.
  const canvas = $('spectrum');
  const pen = canvas.getContext('2d');
  let context, analyser, bins, specFrame = 0;
  let nativeOnly = location.protocol === 'file:';
  function setupAudio() {
    if (nativeOnly || !window.AudioContext) return;
    try {
      context ||= new AudioContext();
      context.resume().then(() => {
        if (analyser || context.state !== 'running') return;
        const meter = context.createAnalyser();
        meter.fftSize = 2048;
        meter.smoothingTimeConstant = 0.76;
        bins = new Uint8Array(meter.frequencyBinCount);
        const source = context.createMediaElementSource(audio);
        source.connect(context.destination);
        source.connect(meter);
        analyser = meter;
      }).catch(() => { nativeOnly = true; });
    } catch {
      nativeOnly = true;
    }
  }
  function drawSpectrum(ms = 0) {
    cancelAnimationFrame(specFrame);
    if (!pen || browsing) return;
    const { width, height } = canvas;
    const live = !audio.paused && !reduced.matches;
    const real = live && analyser && context.state === 'running';
    if (real) analyser.getByteFrequencyData(bins);
    pen.clearRect(0, 0, width, height);
    const hue = pen.createLinearGradient(0, 0, width, 0);
    hue.addColorStop(0, '#78c8b7');
    hue.addColorStop(0.52, '#f1ce8d');
    hue.addColorStop(1, '#dbac69');
    pen.fillStyle = hue;
    pen.globalAlpha = live ? 1 : 0.64;
    const count = 100, stride = width / count;
    for (let i = 0; i < count; i++) {
      const x = i / count;
      const shift = ms / 560;
      // Logarithmic bin spacing keeps the orchestral low and midrange visible.
      const level = real ? bins[Math.round(2 * 320 ** x)] / 255 :
        Math.abs(Math.sin(14 * x + shift) * Math.cos(25 * x - shift) * (0.6 + 0.32 * Math.sin(i * 8 + shift)));
      const bar = 4 + level * (height - 5);
      pen.fillRect(i * stride, (height - bar) / 2, stride - 3, bar);
    }
    if (live) specFrame = requestAnimationFrame(drawSpectrum);
  }
  function trackFromHash(rawHash = location.hash) {
    const raw = decodeURIComponent(rawHash.replace(/^#/, '')).trim();
    if (!raw) return null;
    const [id, weather] = raw.split(':');
    return tracks.find(t => t.id === id && t.weather === (weather === 'rain' ? 'rain' : 'clear'))
      || tracks.find(t => t.id === id) || null;
  }
  function parseHostTarget(href) {
    let u;
    try { u = new URL(href, baseDir); } catch { return null; }
    if (u.origin !== baseDir.origin || !u.href.startsWith(baseDir.href)) return null;
    const relFull = u.href.slice(baseDir.href.length);
    const pathPart = relFull.split(/[?#]/)[0];
    if (pathPart && !pathPart.endsWith('.html') && !pathPart.endsWith('/')) return null;
    const normalized = (!pathPart || pathPart.endsWith('/')) ? pathPart + 'index.html' : pathPart;
    return {
      url: u.href,
      rel: (pathPart || 'index.html') + u.search + u.hash,
      isOst: normalized === 'ost.html',
      hash: u.hash,
    };
  }
  function syncAddress(rel, push) {
    try {
      if (push) {
        if (!historyBootstrapped) {
          history.replaceState({ ostHost: true, url: 'ost.html' + location.hash }, '', 'ost.html' + location.hash);
          historyBootstrapped = true;
        }
        const curRel = location.href.startsWith(baseDir.href) ? location.href.slice(baseDir.href.length) : '';
        if (curRel !== rel) history.pushState({ ostHost: true, url: rel }, '', rel);
      } else {
        history.replaceState({ ostHost: true, url: rel }, '', rel);
      }
    } catch {}
  }
  function openFrame(targetUrl, push = true) {
    const target = parseHostTarget(targetUrl);
    if (!target || target.isOst) return closeFrame(target?.hash || '', push, Boolean(target?.hash));
    if (!pageFrame) {
      pageFrame = document.createElement('iframe');
      pageFrame.id = 'page-frame';
      pageFrame.title = '벨로른 연대기 페이지';
      pageFrame.addEventListener('load', () => {
        try {
          if (pageFrame.contentDocument?.title && browsing) document.title = pageFrame.contentDocument.title;
          const loaded = parseHostTarget(pageFrame.contentWindow.location.href);
          if (loaded && !loaded.isOst) {
            currentFrameUrl = loaded.url;
            if (browsing) syncAddress(loaded.rel, false);
          }
        } catch {}
      });
      pageFrame.src = target.url;
      document.body.append(pageFrame);
    } else if (currentFrameUrl !== target.url) {
      try { pageFrame.contentWindow.location.replace(target.url); }
      catch { pageFrame.src = target.url; }
    } else if (browsing) {
      try { pageFrame.contentWindow.scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' }); } catch {}
    }
    pageFrame.hidden = false;
    currentFrameUrl = target.url;
    browsing = true;
    document.body.classList.add('browsing');
    cancelAnimationFrame(specFrame);
    if (push) syncAddress(target.rel, true);
    updateMini();
    try { pageFrame.contentWindow?.focus(); } catch {}
  }
  function closeFrame(hash = '', push = true, scrollToPlayer = false) {
    const wasBrowsing = browsing;
    browsing = false;
    document.body.classList.remove('browsing');
    if (pageFrame) {
      try { pageFrame.contentDocument?.querySelectorAll('video').forEach(v => { if (!v.muted) v.pause(); }); } catch {}
      pageFrame.hidden = true;
    }
    document.title = ostTitle;
    const cleanHash = hash ? (hash.startsWith('#') ? hash : '#' + hash) : '';
    const rel = 'ost.html' + cleanHash;
    if (push && (wasBrowsing || cleanHash)) syncAddress(rel, true);
    updateMini();
    const targetTrack = cleanHash ? trackFromHash(cleanHash) : null;
    if (targetTrack && (targetTrack !== current || audio.paused)) select(targetTrack);
    drawSpectrum();
    if (scrollToPlayer) $('player').scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth' });
  }
  $('return').addEventListener('click', event => {
    if (!browsing) return;
    event.preventDefault();
    closeFrame('', true, true);
  });
  $('mini-close').addEventListener('click', () => {
    audio.pause();
    const dest = currentFrameUrl;
    if (browsing && dest) location.replace(dest);
  });
  document.addEventListener('click', event => {
    if (!started || browsing || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const a = event.target.closest('a[href]');
    if (!a || a.hasAttribute('download')) return;
    const targetAttr = a.getAttribute('target');
    if (targetAttr && targetAttr !== '_self') return;
    const raw = a.getAttribute('href');
    if (!raw || raw.startsWith('#') || raw.startsWith('mailto:') || raw.startsWith('tel:') || raw.startsWith('javascript:')) return;
    const target = parseHostTarget(a.href);
    if (!target) return;
    event.preventDefault();
    if (target.isOst) {
      if (target.hash) {
        const track = trackFromHash(target.hash);
        if (track) select(track);
      } else {
        window.scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' });
      }
      return;
    }
    openFrame(target.url, true);
  });
  window.addEventListener('popstate', () => {
    const target = parseHostTarget(location.href);
    if (!target || target.isOst) {
      if (browsing) closeFrame(location.hash, false, false);
      else if (location.hash) {
        const track = trackFromHash(location.hash);
        if (track && track !== current) select(track);
      }
    } else if (started || browsing) {
      openFrame(target.url, false);
    }
  });
  window.__BELLORN_OST_HOST__ = {
    canNavigate: href => Boolean(parseHostTarget(href)),
    navigate: href => openFrame(href, true),
    syncUrl: (href, title) => {
      if (!browsing) return;
      const target = parseHostTarget(href);
      if (target && !target.isOst) {
        currentFrameUrl = target.url;
        syncAddress(target.rel, false);
      }
      if (title) document.title = title;
    },
    pauseForMedia: () => {
      if (!audio.paused) audio.pause();
    },
  };
  if ('mediaSession' in navigator) {
    const handlers = {
      play: () => start(),
      pause: () => audio.pause(),
      previoustrack: () => move(-1),
      nexttrack: () => move(1),
      seekbackward: d => seek(audio.currentTime - (d?.seekOffset || 10)),
      seekforward: d => seek(audio.currentTime + (d?.seekOffset || 10)),
      seekto: d => { if (typeof d?.seekTime === 'number') seek(d.seekTime); },
    };
    for (const [name, fn] of Object.entries(handlers)) {
      try { navigator.mediaSession.setActionHandler(name, fn); } catch {}
    }
  }
  const initial = trackFromHash();
  if (initial) {
    current = initial;
    resetQueue();
    const img = stage.querySelector('img');
    img.src = art(current.id);
    img.alt = (townFor(current.id)?.name || '메인 테마') + ' 컨셉 아트';
  }
  window.addEventListener('hashchange', () => {
    if (browsing) return;
    const target = trackFromHash();
    if (target) select(target);
  });
  reduced.addEventListener('change', () => drawSpectrum());
  audio.src = src(current);
  audio.volume = $('volume').valueAsNumber;
  updateVolume();
  updateTrack();
  syncPlayback();
})();
