(() => {
  'use strict';
  const hideKey = 'bellorn_prereg_popup_hide_until';
  const seenKey = 'bellorn_prereg_popup_seen';

  function shouldShow() {
    if (window.parent !== window || document.body.dataset.page === 'preregister' ||
        document.body.matches('.in-ost-host, [data-page="ost"].browsing') ||
        document.querySelector('dialog[open]')) return false;

    try {
      if (localStorage.getItem('bellorn_prereg_receipt_v1') !== null ||
          Number(localStorage.getItem(hideKey)) > Date.now()) return false;
    } catch {}
    try {
      if (sessionStorage.getItem(seenKey) === '1') return false;
    } catch {}
    return true;
  }

  function showPopup() {
    if (!shouldShow()) return;
    const dialog = document.createElement('dialog');
    if (!dialog.showModal) return;
    dialog.className = 'prereg-modal';
    dialog.setAttribute('aria-labelledby', 'prereg-modal-title');
    dialog.setAttribute('aria-describedby', 'prereg-modal-lead');
    dialog.innerHTML = `
      <div class="prereg-art">
        <img src="media/ost/art/main-theme.jpg" alt="">
        <button type="button" class="prereg-x" aria-label="팝업 닫기" autofocus>×</button>
        <span>1월 중 정식 출시 예정</span>
      </div>
      <div class="prereg-copy">
        <p class="prereg-season">SEASON 1 PRE-REGISTRATION</p>
        <h2 id="prereg-modal-title">벨로른 연대기 <em>사전 예약</em></h2>
        <p id="prereg-modal-lead">지금 예약하고 정식 오픈 당일에 세 가지 보상을 받으세요.</p>
        <ul class="prereg-rewards">
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3a3 3 0 0 0 6 0l4 1.5 3 6-4 2-1-2V21H7V10.5l-1 2-4-2 3-6Z M7 18h10"/></svg>
            <div><strong>S급 스페셜 치장 뽑기 상자</strong> <span>상의 1 · 하의 1</span></div>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10V7q0-3 3-3h8q3 0 3 3v3M7 14h10v-2a2 2 0 0 1 4 0v6H3v-6a2 2 0 0 1 4 0zM5 18v3m14-3v3"/></svg>
            <div><strong>S급 스페셜 가구 뽑기 상자</strong> <span>집 꾸미기 랜덤 1개</span></div>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C2 8 6 0 9.5 3.5L12 8l2.5-4.5C18 0 22 8 12 8Z"/></svg>
            <div><strong>초기 정착 스타트업 패키지</strong> <span>1,000 주화 · 귀환 주문서 3 · 포획 그물 3 · <span>고급 요리 16 · 한정 칭호</span></span></div>
          </li>
        </ul>
        <a class="realm-action prereg-cta" href="preregister.html">사전 예약 하러 가기 ↗</a>
      </div>
      <div class="prereg-tools">
        <button type="button" class="prereg-hide">오늘 하루 보지 않기</button>
        <button type="button" class="prereg-close">닫기</button>
      </div>`;

    function dismiss() {
      try { sessionStorage.setItem(seenKey, '1'); } catch {}
      dialog.close();
    }

    dialog.querySelector('.prereg-hide').addEventListener('click', () => {
      try {
        localStorage.setItem(hideKey, String(Date.now() + 24 * 60 * 60 * 1000));
        dialog.close();
      } catch {
        dismiss();
      }
    });
    dialog.querySelectorAll('.prereg-x, .prereg-close, .prereg-cta').forEach(control => {
      control.addEventListener('click', dismiss);
    });
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dismiss();
    });
    // Keep page shortcuts (including the OST player) behind the modal.
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      dismiss();
    });
    dialog.addEventListener('close', () => dialog.remove(), {once: true});
    document.body.append(dialog);
    dialog.showModal();
  }

  const schedule = () => setTimeout(showPopup, 350);
  if (document.readyState === 'complete') schedule();
  else window.addEventListener('load', schedule, {once: true});
})();
