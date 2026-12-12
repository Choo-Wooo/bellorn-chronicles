(() => {
  'use strict';

  const dialog = document.querySelector('#teaser-dialog');
  const player = document.querySelector('#teaser-player');
  const hero = document.querySelector('#hero-loop');
  const chapters = document.querySelector('#teaser .teaser-chapters');
  const theaterChapters = chapters.cloneNode(true);
  const message = document.querySelector('#teaser-message');
  const chapterButtons = [...theaterChapters.querySelectorAll('[data-seconds]')];
  for (const button of chapterButtons) button.removeAttribute('aria-haspopup');
  const credits = document.querySelector('#teaser .teaser-credits').cloneNode(true);
  dialog.append(theaterChapters, credits);

  let resumeHero = false;
  let pendingTime = null;

  function seek() {
    if (pendingTime !== null && player.readyState >= HTMLMediaElement.HAVE_METADATA) {
      player.currentTime = pendingTime;
      pendingTime = null;
    }
  }

  function playFrom(seconds) {
    if (!dialog.open) {
      resumeHero = !hero.paused;
      hero.pause();
      dialog.showModal();
      dialog.scrollTop = 0;
    }
    message.hidden = true;
    pendingTime = seconds;
    seek();
    player.play().catch(error => {
      if (dialog.open && error.name !== 'AbortError') message.hidden = false;
    });
  }

  document.querySelectorAll('[data-open-teaser]').forEach(button => {
    button.addEventListener('click', () => playFrom(0));
  });
  for (const group of [chapters, theaterChapters]) {
    group.addEventListener('click', event => {
      const button = event.target.closest('button[data-seconds]');
      if (button) playFrom(Number(button.dataset.seconds));
    });
  }
  player.addEventListener('loadedmetadata', seek);
  player.addEventListener('timeupdate', () => {
    const current = chapterButtons.filter(button => Number(button.dataset.seconds) <= player.currentTime).pop();
    for (const button of chapterButtons) {
      if (button === current) button.setAttribute('aria-current', 'time');
      else button.removeAttribute('aria-current');
    }
  });
  player.addEventListener('playing', () => { message.hidden = true; });
  player.addEventListener('error', () => { message.hidden = false; });
  document.querySelector('#teaser-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    pendingTime = null;
    player.pause();
    credits.open = false;
    if (resumeHero) hero.play().catch(() => {});
  });
})();
