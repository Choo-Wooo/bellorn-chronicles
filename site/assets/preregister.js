(() => {
  'use strict';

  const form = document.getElementById('prereg-form');
  if (!form) return;

  const endpoint = form.dataset.endpoint;
  const statsUrl = form.dataset.stats;
  const countNode = document.getElementById('pr-count-num');
  const mojangInput = document.getElementById('pr-mojang');
  const nameInput = document.getElementById('pr-name');
  const emailInput = document.getElementById('pr-email');
  const consentInput = document.getElementById('pr-consent');
  const websiteInput = document.getElementById('pr-website');
  const errorBox = document.getElementById('pr-error');
  const submitBtn = document.getElementById('pr-submit');
  const submitLabel = submitBtn.querySelector('.pr-btn-label');
  const doneBox = document.getElementById('pr-done');
  const resCodeNode = document.getElementById('pr-res-code');
  const resMojangNode = document.getElementById('pr-res-mojang');
  const resetBtn = document.getElementById('pr-reset-btn');

  const STORAGE_KEY = 'bellorn_prereg_receipt_v1';
  const MOJANG_RE = /^[A-Za-z0-9_]{3,16}$/;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function renderCount(n) {
    if (!countNode || typeof n !== 'number' || Number.isNaN(n)) return;
    countNode.textContent = n.toLocaleString('ko-KR');
  }

  async function refreshStats() {
    if (!statsUrl) return;
    try {
      const res = await fetch(statsUrl, { method: 'GET', mode: 'cors', cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok && typeof data.count === 'number') {
        renderCount(data.count);
      }
    } catch {
      // Keep placeholder dash if network is offline.
    }
  }

  function clearErrors() {
    errorBox.hidden = true;
    errorBox.textContent = '';
    [mojangInput, nameInput, emailInput, consentInput].forEach((el) => {
      el.removeAttribute('aria-invalid');
    });
  }

  function showError(message, field) {
    errorBox.textContent = message;
    errorBox.hidden = false;
    const map = {
      mojangId: mojangInput,
      name: nameInput,
      email: emailInput,
      consent: consentInput,
    };
    const target = map[field];
    if (target) {
      target.setAttribute('aria-invalid', 'true');
      target.focus();
    }
  }

  function showReceipt(receipt, focusBox = false) {
    resCodeNode.textContent = receipt.reservationCode || 'BLN-OK';
    resMojangNode.textContent = receipt.mojangId || '';
    form.hidden = true;
    doneBox.hidden = false;
    if (focusBox) doneBox.focus();
  }

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && saved.mojangId && saved.reservationCode) {
      showReceipt(saved, false);
    }
  } catch {
    // Ignore storage errors in restricted contexts.
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
      doneBox.hidden = true;
      form.hidden = false;
      form.reset();
      clearErrors();
      mojangInput.focus();
    });
  }

  [mojangInput, nameInput, emailInput, consentInput].forEach((el) => {
    el.addEventListener('input', () => {
      if (el.getAttribute('aria-invalid') === 'true') el.removeAttribute('aria-invalid');
    });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearErrors();

    const mojangId = mojangInput.value.trim();
    const name = nameInput.value.trim().replace(/\s+/g, ' ');
    const email = emailInput.value.trim();
    const consent = consentInput.checked;
    const website = websiteInput ? websiteInput.value : '';

    if (!MOJANG_RE.test(mojangId)) {
      showError('Mojang ID는 영문·숫자·밑줄(_) 조합 3~16자로 입력해 주세요.', 'mojangId');
      return;
    }
    if (!name || name.length > 40) {
      showError('이름(또는 호칭)을 1~40자 이내로 입력해 주세요.', 'name');
      return;
    }
    if (!email || email.length > 120 || !EMAIL_RE.test(email)) {
      showError('올바른 이메일 주소를 입력해 주세요.', 'email');
      return;
    }
    if (!consent) {
      showError('사전 예약 및 보상 지급을 위해 개인정보 수집·이용에 동의해 주세요.', 'consent');
      return;
    }

    submitBtn.disabled = true;
    submitLabel.textContent = '사전 예약 등록 중…';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        mode: 'cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mojangId, name, email, consent, website }),
      });

      let data = null;
      try { data = await res.json(); } catch {}

      if (!res.ok || !data || !data.ok) {
        showError(
          (data && data.error) || '사전 예약 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
          data && data.field
        );
        return;
      }

      if (typeof data.count === 'number') {
        renderCount(data.count);
      }
      const receipt = {
        reservationCode: data.reservationCode,
        mojangId: data.mojangId,
        createdAt: data.createdAt,
      };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(receipt)); } catch {}
      showReceipt(receipt, true);
    } catch {
      showError('서버와 통신하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.', 'form');
    } finally {
      submitBtn.disabled = false;
      submitLabel.textContent = '사전 예약 완료하고 스타트업 패키지 예약하기';
    }
  });

  refreshStats();
})();
