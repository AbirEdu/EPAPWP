/**
 * Ekalavya Performing Arts — script.js
 */
// Uses nginx proxy on Docker (:80), direct on local dev (:3000/:8000)
const API_BASE = window.location.port === '80' || window.location.port === '' ? '/api' : 'http://localhost:8000';

// Turns a FastAPI error body into readable text — `detail` can be a plain
// string or (on 422 validation errors) an array of {loc, msg} objects.
function formatApiError(data, fallback) {
  const detail = data && data.detail;
  if (!detail) return fallback;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail
      .map(d => {
        if (typeof d === 'string') return d;
        const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : '';
        const hideField = !field || field === '__root__' || field === 'body';
        return hideField ? d.msg : `${field}: ${d.msg}`;
      })
      .filter(Boolean)
      .join(' | ') || fallback;
  }
  return fallback;
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

// ══════════════════════════════════════════
// HERO CAROUSEL — admin-managed slides (Content tab in the admin panel).
// Falls back to the static slides already in the HTML below if the API
// returns none, so the homepage is never left with an empty carousel.
// ══════════════════════════════════════════
(async function loadHeroCarousel() {
  const CATEGORY_LABELS = { EPA: 'Ekalavya Performing Arts', PWP: 'Picture Wicture Productions' };
  try {
    const res = await fetch(`${API_BASE}/carousel/active`);
    if (!res.ok) return;
    const slides = await res.json();
    if (!Array.isArray(slides) || slides.length === 0) return;

    const indicators = document.getElementById('carouselIndicators');
    const inner = document.getElementById('carouselInner');
    const carouselEl = document.getElementById('eventCarousel');
    if (!indicators || !inner || !carouselEl) return;

    indicators.innerHTML = slides.map((_, i) =>
      `<button type="button" data-bs-target="#eventCarousel" data-bs-slide-to="${i}" class="${i === 0 ? 'active' : ''}"></button>`
    ).join('');

    inner.innerHTML = slides.map((s, i) => {
      const metaParts = [];
      if (s.event_date) {
        const d = new Date(s.event_date);
        if (!isNaN(d.getTime())) metaParts.push(`<i class="bi bi-calendar3"></i> ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`);
      }
      if (s.venue) metaParts.push(`<i class="bi bi-geo-alt-fill"></i> ${escapeHtml(s.venue)}`);
      const meta = metaParts.length ? `<p class="hero-meta">${metaParts.join(' &nbsp;·&nbsp; ')}</p>` : '';
      const desc = s.description ? `<p>${escapeHtml(s.description)}</p>` : '';
      const cta = s.booking_url
        ? `<a class="btn btn-hero" href="${escapeHtml(s.booking_url)}" target="_blank" rel="noopener">Book Your Ticket</a>`
        : ''; // no booking link yet → no button at all (no "Opening Soon" placeholder)
      return `
        <div class="carousel-item ${i === 0 ? 'active' : ''}">
          <div class="hero-slide kotha-slide" style="background-color:#110010;background-image:linear-gradient(135deg,#0f0f1a 0%,#2a0020 100%);">
            <div class="kotha-text hero-content">
              <span class="hero-tag">${escapeHtml(CATEGORY_LABELS[s.category] || s.category)}</span>
              <h2>${escapeHtml(s.show_name)}</h2>
              ${desc}
              ${meta}
              ${cta}
            </div>
            <div class="kotha-image">
              <img src="${s.poster_image}" alt="${escapeHtml(s.show_name)}">
            </div>
          </div>
        </div>`;
    }).join('');

    // Re-init the Bootstrap Carousel now that its slides changed under it
    if (window.bootstrap?.Carousel) {
      bootstrap.Carousel.getInstance(carouselEl)?.dispose();
      new bootstrap.Carousel(carouselEl, { interval: 4500, ride: 'carousel' });
    }
  } catch { /* network/parse error — keep the static fallback slides */ }
})();

// ══════════════════════════════════════════
// RECENT PERFORMANCES — admin-managed (Content tab in the admin panel).
// Falls back to the static cards already in the HTML below if the API
// returns none. Paginates 6 per page once there are more than that.
// ══════════════════════════════════════════
(async function loadPerformances() {
  const CATEGORY_LABELS = { EPA: 'Ekalavya Performing Arts', PWP: 'Picture Wicture Productions' };
  const PER_PAGE = 6;
  let items = [];
  let page = 0;

  function renderPage() {
    const grid = document.getElementById('performancesGrid');
    const totalPages = Math.max(1, Math.ceil(items.length / PER_PAGE));
    page = Math.min(page, totalPages - 1);
    const pageItems = items.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);

    grid.innerHTML = pageItems.map(p => {
      const desc = p.description ? `<p>${escapeHtml(p.description)}</p>` : '';
      const location = p.location ? `<span class="perf-venue"><i class="bi bi-geo-alt"></i> ${escapeHtml(p.location)}</span>` : '';
      const catClass = p.category === 'PWP' ? 'cat-pwp' : 'cat-epa';
      return `
        <div class="col-md-6 col-lg-4"><div class="perf-card">
          <div class="ratio ratio-16x9"><iframe src="https://www.youtube.com/embed/${encodeURIComponent(p.youtube_video_id)}" title="${escapeHtml(p.title)}" allowfullscreen></iframe></div>
          <div class="perf-info">
            <h5>${escapeHtml(p.title)}</h5>
            ${desc}
            ${location}
            <span class="perf-category ${catClass}">${escapeHtml(CATEGORY_LABELS[p.category] || p.category)}</span>
          </div>
        </div></div>`;
    }).join('');

    const pagination = document.getElementById('performancesPagination');
    pagination.classList.toggle('d-none', items.length <= PER_PAGE);
    document.getElementById('perfPageIndicator').textContent = `${page + 1} / ${totalPages}`;
    document.getElementById('perfPrev').disabled = page === 0;
    document.getElementById('perfNext').disabled = page >= totalPages - 1;
  }

  document.getElementById('perfPrev')?.addEventListener('click', () => { if (page > 0) { page--; renderPage(); } });
  document.getElementById('perfNext')?.addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(items.length / PER_PAGE));
    if (page < totalPages - 1) { page++; renderPage(); }
  });

  try {
    const res = await fetch(`${API_BASE}/performances`);
    if (!res.ok) return;
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return;
    items = data;
    renderPage();
  } catch { /* network/parse error — keep the static fallback cards */ }
})();

// ══════════════════════════════════════════
// ANNOUNCEMENT BANNER — admin-managed (Content tab in the admin panel).
// Fetches GET /announcement; if active with a message, renders the chosen
// particle effect and shows the badge. Dismissal is remembered per visitor
// keyed by the message text itself, so editing the message re-shows the
// banner even to people who already dismissed the old one.
// ══════════════════════════════════════════
(async function loadAnnouncementBanner() {
  const DISMISS_KEY = 'eka_announcement_dismissed';
  const overlay = document.getElementById('bdayOverlay');
  if (!overlay) return;

  const EFFECT_EMOJI = { balloons: '🎈', sparkle: '✨', rain: '🌧️', confetti: '🎉', snow: '❄️', crackers: '🎆', hearts: '💕', cake: '🎂', none: '📢' };
  const EFFECT_PARTICLE_COUNT = { balloons: 8, sparkle: 24, rain: 40, confetti: 30, snow: 26, hearts: 20, cake: 10 };
  const PARTICLE_COLORS = ['#8B0000', '#d4a017', '#2f7d6b', '#c9628a', '#3a6ea5'];

  function renderParticles(effect) {
    const layer = document.getElementById('bdayEffectLayer');
    if (!layer) return;
    if (effect === 'crackers') { renderCrackerBursts(layer); return; }
    const count = EFFECT_PARTICLE_COUNT[effect] || 0;
    if (count === 0) return;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const el = document.createElement('span');
      el.className = `eka-particle eka-particle--${effect}`;
      el.style.left = `${Math.random() * 100}%`;
      el.style.animationDelay = `${(Math.random() * 6).toFixed(2)}s`;
      el.style.animationDuration = `${(6 + Math.random() * 8).toFixed(2)}s`;
      if (effect === 'balloons' || effect === 'confetti' || effect === 'hearts') {
        const color = PARTICLE_COLORS[i % PARTICLE_COLORS.length];
        el.style.setProperty('--eka-color', color);
        el.style.setProperty('--eka-color-light', color);
      }
      if (effect === 'cake') el.textContent = '🎂';
      frag.appendChild(el);
    }
    layer.appendChild(frag);
  }

  // Fireworks: several bursts, each a ring of sparks sharing one origin point
  // and one animation delay — --eka-dx/--eka-dy (per-spark endpoint offsets)
  // are what makes them radiate outward instead of just drifting like the
  // other effects.
  function renderCrackerBursts(layer) {
    const BURSTS = 6;
    const SPARKS_PER_BURST = 12;
    const frag = document.createDocumentFragment();
    for (let b = 0; b < BURSTS; b++) {
      const originLeft = 10 + Math.random() * 80;
      const originTop = 10 + Math.random() * 40;
      const delay = (b * 1.4 + Math.random() * 0.6).toFixed(2);
      const duration = (1.1 + Math.random() * 0.4).toFixed(2);
      const color = PARTICLE_COLORS[b % PARTICLE_COLORS.length];
      for (let s = 0; s < SPARKS_PER_BURST; s++) {
        const angle = (360 / SPARKS_PER_BURST) * s + (Math.random() * 12 - 6);
        const dist = 45 + Math.random() * 35;
        const rad = angle * Math.PI / 180;
        const el = document.createElement('span');
        el.className = 'eka-particle eka-particle--crackers';
        el.style.left = `${originLeft}%`;
        el.style.top = `${originTop}%`;
        el.style.animationDelay = `${delay}s`;
        el.style.animationDuration = `${duration}s`;
        el.style.setProperty('--eka-color', color);
        el.style.setProperty('--eka-dx', `${(Math.cos(rad) * dist).toFixed(1)}px`);
        el.style.setProperty('--eka-dy', `${(Math.sin(rad) * dist).toFixed(1)}px`);
        frag.appendChild(el);
      }
    }
    layer.appendChild(frag);
  }

  try {
    const res = await fetch(`${API_BASE}/announcement`);
    if (!res.ok) { overlay.remove(); return; }
    const cfg = await res.json();
    if (!cfg || !cfg.active || !cfg.message) { overlay.remove(); return; }
    // Fingerprint includes updated_at, not just the message text, so any
    // admin Save — even re-activating with the exact same wording — clears
    // prior dismissals instead of staying hidden for people who saw it before.
    const fingerprint = `${cfg.updated_at || ''}|${cfg.message}`;
    if (localStorage.getItem(DISMISS_KEY) === fingerprint) { overlay.remove(); return; }

    document.getElementById('bdayBadgeText').textContent = cfg.message;
    document.getElementById('bdayBadgeEmoji').textContent = EFFECT_EMOJI[cfg.effect] || '📢';
    renderParticles(cfg.effect);

    // The badge's top offset is measured from the nav's actual rendered
    // height rather than hardcoded per breakpoint — the two-row nav (brand
    // row + menu row) varies too much across widths and mobile-menu
    // open/closed states for a handful of fixed pixel tiers to reliably
    // clear it without overlapping. Re-measured on resize, whenever the
    // mobile menu opens/closes, and whenever the shrink-on-scroll nav (see
    // the scroll listener below) changes height — all four change the
    // nav's rendered height.
    const mainNav = document.getElementById('mainNav');
    function positionBadge() {
      if (!mainNav) return;
      overlay.style.setProperty('--bday-nav-bottom', `${Math.round(mainNav.getBoundingClientRect().bottom)}px`);
    }
    positionBadge();
    window.repositionAnnouncementBadge = positionBadge;
    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(positionBadge, 100);
    });
    document.getElementById('navbarNav')?.addEventListener('shown.bs.collapse', positionBadge);
    document.getElementById('navbarNav')?.addEventListener('hidden.bs.collapse', positionBadge);

    // On phones the full-width pill covers too much of the screen to leave
    // up indefinitely, so it auto-shrinks to a small tappable icon after a
    // few seconds; tapping it re-expands (and re-arms the same timer) until
    // the visitor actually dismisses it via the close button. Desktop/tablet
    // keep the pill up the whole time — plenty of room there.
    const badge = document.getElementById('bdayBadge');
    const isMobile = () => window.matchMedia('(max-width: 480px)').matches;
    let collapseTimer;
    function armCollapseTimer() {
      clearTimeout(collapseTimer);
      if (!isMobile()) return;
      collapseTimer = setTimeout(() => badge.classList.add('bday-collapsed'), 4500);
    }
    armCollapseTimer();

    window.expandBdayBadge = function () {
      badge.classList.remove('bday-collapsed');
      armCollapseTimer();
    };

    window.dismissBdayOverlay = function () {
      clearTimeout(collapseTimer);
      localStorage.setItem(DISMISS_KEY, fingerprint);
      overlay.classList.add('bday-overlay-hide');
      setTimeout(() => overlay.remove(), 400);
    };
  } catch {
    overlay.remove();
  }
})();

// ══════════════════════════════════════════
// MODAL HELPERS  (Bootstrap + manual fallback)
// ══════════════════════════════════════════
function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (window.bootstrap?.Modal) {
    const inst = bootstrap.Modal.getInstance(el) || new bootstrap.Modal(el);
    inst.show();
  } else {
    el.style.cssText = 'display:flex;align-items:center;justify-content:center;position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,0.65)';
    el.classList.add('show');
    document.body.style.overflow = 'hidden';
  }
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (window.bootstrap?.Modal) {
    bootstrap.Modal.getInstance(el)?.hide();
  } else {
    el.style.display = 'none';
    el.classList.remove('show');
    document.body.style.overflow = '';
  }
}

// Close on backdrop click / data-bs-dismiss
document.addEventListener('click', e => {
  if (e.target.matches('[data-bs-dismiss="modal"]') || e.target.closest('[data-bs-dismiss="modal"]')) {
    closeModal(e.target.closest('.modal')?.id);
  }
  if (e.target.classList.contains('modal') && e.target.classList.contains('show')) {
    closeModal(e.target.id);
  }
});

// ══════════════════════════════════════════
// DATE OF BIRTH → auto-calculated Age + conditional Parent's Name
// ══════════════════════════════════════════
const dobInput          = document.getElementById('dobInput');
const ageField           = document.getElementById('ageField');
const parentNameWrapper  = document.getElementById('parentNameWrapper');
const parentNameInput    = document.getElementById('parentNameInput');

function calculateAge(dobStr) {
  const dob = new Date(dobStr);
  if (isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) age--;
  return age;
}

// Note: parent_name is intentionally never marked `required` in the DOM —
// it's conditionally hidden, and a hidden required field breaks native
// checkValidity()/reportValidity(). The <18 requirement is instead enforced
// explicitly in the submit handler below.
function updateAgeAndParentField() {
  const age = calculateAge(dobInput?.value);
  if (age === null || age < 0) {
    ageField.value = '';
    parentNameWrapper.classList.add('d-none');
    return;
  }
  ageField.value = age;
  if (age < 18) {
    parentNameWrapper.classList.remove('d-none');
  } else {
    parentNameWrapper.classList.add('d-none');
    parentNameInput.value = '';
  }
}

dobInput?.addEventListener('change', updateAgeAndParentField);
dobInput?.addEventListener('input', updateAgeAndParentField);

// ══════════════════════════════════════════
// JOIN US — opens registration directly, no login
// ══════════════════════════════════════════
window.openRegistrationDirect = function () {
  const alertEl = document.getElementById('formAlert');
  if (alertEl) { alertEl.className = 'alert d-none'; alertEl.textContent = ''; }
  document.getElementById('registrationForm')?.reset();
  document.querySelectorAll('.rating-badge').forEach(b => b.textContent = '5');
  updateAgeAndParentField();
  openModal('registerModal');
};

// ══════════════════════════════════════════
// ADMIN LINK — opens admin login modal
// ══════════════════════════════════════════
window.openAdminLogin = function (e) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  e?.preventDefault();
  document.getElementById('adminLoginError')?.classList.add('d-none');
  document.getElementById('adminLoginPass').value = '';
  openModal('adminLoginModal');
};

// ══════════════════════════════════════════
// ADMIN LOGIN FORM
// ══════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {

  document.getElementById('adminLoginForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const username = document.getElementById('adminLoginUser').value.trim();
    const password = document.getElementById('adminLoginPass').value;
    const errBox   = document.getElementById('adminLoginError');
    const btn      = document.getElementById('adminLoginBtn');
    const btnText  = document.getElementById('adminLoginBtnText');
    const btnSpin  = document.getElementById('adminLoginBtnSpinner');

    btnText.classList.add('d-none');
    btnSpin.classList.remove('d-none');
    btn.disabled = true;
    errBox.classList.add('d-none');

    let ok = false;

    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (res.ok) {
        ok = true;
      } else {
        errBox.textContent = formatApiError(data, 'Invalid credentials.');
        errBox.classList.remove('d-none');
      }
    } catch {
      errBox.textContent = 'Could not reach the server. Please try again.';
      errBox.classList.remove('d-none');
    }

    if (ok) {
      // Pass credentials via sessionStorage for admin.html to re-authenticate itself
      sessionStorage.setItem('eka_pending_admin_user', username);
      sessionStorage.setItem('eka_pending_admin_pass', password);
      closeModal('adminLoginModal');
      setTimeout(() => { window.location.href = 'admin.html'; }, 200);
    }

    btnText.classList.remove('d-none');
    btnSpin.classList.add('d-none');
    btn.disabled = false;
  });

  // ══════════════════════════════════════════
  // REGISTRATION FORM SUBMIT (public — no auth)
  // ══════════════════════════════════════════
  document.getElementById('submitRegistration')?.addEventListener('click', async () => {
    const form    = document.getElementById('registrationForm');
    const alertEl = document.getElementById('formAlert');
    const btn     = document.getElementById('submitRegistration');
    const btnText = document.getElementById('submitText');
    const btnSpin = document.getElementById('submitSpinner');

    if (!form.checkValidity()) { form.reportValidity(); return; }

    const age = calculateAge(form.dob.value);
    if (age === null || age < 0) {
      alertEl.className = 'alert alert-warning';
      alertEl.textContent = 'Please enter a valid Date of Birth.';
      alertEl.classList.remove('d-none');
      return;
    }
    if (age < 5 || age > 100) {
      alertEl.className = 'alert alert-warning';
      alertEl.textContent = 'Age calculated from Date of Birth must be between 5 and 100.';
      alertEl.classList.remove('d-none');
      return;
    }
    if (age < 18 && !form.parent_name.value.trim()) {
      alertEl.className = 'alert alert-warning';
      alertEl.textContent = "Please enter the Parent's / Guardian's Name (required for registrants under 18).";
      alertEl.classList.remove('d-none');
      return;
    }

    const interests = [...form.querySelectorAll('input[name="interests"]:checked')].map(c => c.value);
    if (!interests.length) {
      alertEl.className = 'alert alert-warning';
      alertEl.textContent = 'Please select at least one area of interest.';
      alertEl.classList.remove('d-none');
      return;
    }

    btnText.classList.add('d-none');
    btnSpin.classList.remove('d-none');
    btn.disabled = true;
    alertEl.classList.add('d-none');

    const payload = {
      name:              form.name.value,
      parent_name:       form.parent_name.value || undefined,
      phone:             form.phone.value,
      email:             form.email.value,
      age:               age,
      dob:               form.dob.value,
      aadhar:            form.aadhar.value || undefined,
      occupation:        form.occupation.value,
      organization:      form.organization.value || undefined,
      current_address:   form.current_address.value,
      permanent_address: form.permanent_address.value || undefined,
      interests,
      ratings: {
        acting:     parseInt(form.rating_acting.value),
        dance:      parseInt(form.rating_dance.value),
        music:      parseInt(form.rating_music.value),
        song:       parseInt(form.rating_song.value),
        recitation: parseInt(form.rating_recitation.value),
        anchoring:  parseInt(form.rating_anchoring.value),
      },
      motivation: form.motivation.value || undefined,
    };

    let ok = false;
    let errMsg = 'Something went wrong submitting your registration. Please try again in a moment.';
    try {
      const res = await fetch(`${API_BASE}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        ok = true;
      } else {
        const data = await res.json().catch(() => ({}));
        errMsg = formatApiError(data, errMsg);
      }
    } catch { /* network error — errMsg stays as generic fallback */ }

    if (ok) {
      alertEl.className = 'alert alert-success';
      alertEl.innerHTML = `🎉 Your request for joining is successfully submitted. EPA PWP team will get back to you in the next business day.`;
      alertEl.classList.remove('d-none');
      form.reset();
      document.querySelectorAll('.rating-badge').forEach(b => b.textContent = '5');

      setTimeout(() => {
        closeModal('registerModal');
        showToast('Request submitted! EPA PWP team will get back to you in the next business day 🎭', 'success');
      }, 2800);
    } else {
      alertEl.className = 'alert alert-danger';
      alertEl.textContent = errMsg;
      alertEl.classList.remove('d-none');
    }

    btnText.classList.remove('d-none');
    btnSpin.classList.add('d-none');
    btn.disabled = false;
  });

  // ══════════════════════════════════════════
  // FEEDBACK FORM
  // ══════════════════════════════════════════
  // Quarter-star "Rate Us" picker (js/stars.js). Required on the form.
  const fbRatingEl = document.getElementById('fbRatingInput');
  const fbRatingErr = document.getElementById('fbRatingError');
  const fbRating = fbRatingEl && window.EpaStars
    ? EpaStars.input(fbRatingEl, { label: 'Rate us out of 5 stars', onChange: v => { if (v && fbRatingErr) fbRatingErr.hidden = true; } })
    : null;

  document.getElementById('feedbackForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.target;
    if (!form.checkValidity()) { form.reportValidity(); return; }
    if (fbRating && !fbRating.get()) {
      fbRatingErr.hidden = false;
      fbRatingEl.focus();
      return;
    }
    const btn  = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Submitting...';
    let ok = false;
    let errMsg = 'Something went wrong submitting your feedback. Please try again in a moment.';
    try {
      const res = await fetch(`${API_BASE}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.fbname.value, email: form.fbemail.value, event: form.fbevent.value, message: form.fbmessage.value, rating: fbRating ? fbRating.get() : null }),
      });
      if (res.ok) {
        ok = true;
      } else {
        const data = await res.json().catch(() => ({}));
        errMsg = formatApiError(data, errMsg);
      }
    } catch { /* network error — errMsg stays as generic fallback */ }

    if (ok) {
      showToast('Thank you for your feedback! 🙏', 'success');
      form.reset();
      if (fbRating) fbRating.set(null);
    } else {
      showToast(errMsg, 'error');
    }
    btn.disabled = false;
    btn.textContent = 'Submit Feedback';
  });

  // Navbar scroll shadow
  window.addEventListener('scroll', () => {
    const nav = document.getElementById('mainNav');
    if (nav) nav.style.boxShadow = window.scrollY > 60 ? '0 2px 30px rgba(0,0,0,0.15)' : '0 1px 20px rgba(0,0,0,0.08)';
  });

  // Shrink-on-scroll (mobile only): the two-logo brand row is tall enough to
  // eat a big chunk of a phone screen, so once the visitor actually starts
  // scrolling it collapses to small icons only, freeing that space back up.
  // Separate add/remove thresholds (40 vs 20) avoid flicker right at the
  // boundary. Re-checks matchMedia every scroll rather than once, so it
  // correctly reverts if the viewport is resized past the breakpoint.
  window.addEventListener('scroll', () => {
    const nav = document.getElementById('mainNav');
    if (!nav) return;
    const wasShrunk = nav.classList.contains('nav-shrunk');
    if (!window.matchMedia('(max-width: 480px)').matches) {
      nav.classList.remove('nav-shrunk');
    } else if (window.scrollY > 40) {
      nav.classList.add('nav-shrunk');
    } else if (window.scrollY < 20) {
      nav.classList.remove('nav-shrunk');
    }
    // The announcement badge's position is derived from the nav's height
    // (see positionBadge() above) — re-measure once the shrink/expand
    // transition finishes whenever this toggle actually changed something.
    if (wasShrunk !== nav.classList.contains('nav-shrunk')) {
      setTimeout(() => window.repositionAnnouncementBadge?.(), 260);
    }
  });

  // Active nav link on scroll
  const secs = document.querySelectorAll('section[id]');
  const links = document.querySelectorAll('.navbar-nav .nav-link');
  window.addEventListener('scroll', () => {
    let cur = '';
    // Section just below the navbar; matches scroll-padding-top in styles.css
    const line = document.getElementById('mainNav').getBoundingClientRect().bottom + 10;
    secs.forEach(s => { if (s.getBoundingClientRect().top <= line) cur = s.id; });
    links.forEach(l => { l.classList.toggle('active', l.getAttribute('href') === `#${cur}`); });
  });

}); // end DOMContentLoaded

// ── Inline helpers ──
window.updateRating = (slider, id) => {
  const el = document.getElementById(id);
  if (el) el.textContent = slider.value;
  const pct = ((slider.value - slider.min) / (slider.max - slider.min)) * 100;
  slider.style.setProperty('--val', `${pct}%`);
};
window.togglePwd = (inputId, btn) => {
  const input = document.getElementById(inputId);
  if (!input) return;
  input.type = input.type === 'text' ? 'password' : 'text';
  btn.innerHTML = input.type === 'password' ? '<i class="bi bi-eye"></i>' : '<i class="bi bi-eye-slash"></i>';
};

function showToast(msg, type = 'success') {
  document.getElementById('liveToast')?.remove();
  const t = document.createElement('div');
  t.id = 'liveToast';
  t.style.cssText = `position:fixed;bottom:24px;right:24px;z-index:99999;background:${type==='success'?'#1a5c3a':'#8B0000'};color:#fff;padding:14px 20px;border-radius:10px;font-size:.9rem;font-weight:500;max-width:340px;box-shadow:0 8px 30px rgba(0,0,0,.25)`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 4000);
}

// ══════════════════════════════════════════
// MOBILE MENU — close after choosing an option
// ══════════════════════════════════════════
(function initMobileMenu() {
  const nav = document.getElementById('mainNav');
  const menu = document.getElementById('navbarNav');
  if (!nav || !menu) return;

  // Measured only while the menu is closed, so an open menu doesn't count.
  const setNavHeight = () => {
    if (menu.classList.contains('show') || menu.classList.contains('collapsing')) return;
    document.documentElement.style.setProperty('--nav-height', `${nav.offsetHeight}px`);
  };
  setNavHeight();
  window.addEventListener('load', setNavHeight);
  window.addEventListener('resize', setNavHeight);

  menu.addEventListener('click', (e) => {
    const item = e.target.closest('a.nav-link, button');
    if (!item || !menu.classList.contains('show')) return; // desktop, or already closed

    // The open menu pushes the page down, so scroll only once it has closed;
    // otherwise the page lands well past the chosen section.
    const hash = item.getAttribute('href');
    const target = hash?.startsWith('#') && document.querySelector(hash);
    if (target) {
      e.preventDefault();
      menu.addEventListener('hidden.bs.collapse', () => {
        setNavHeight();
        history.pushState(null, '', hash);
        target.scrollIntoView();
      }, { once: true });
    }
    bootstrap.Collapse.getOrCreateInstance(menu, { toggle: false }).hide();
  }, true); // capture: the Admin button's handler stops the event bubbling up here
})();

// ══════════════════════════════════════════
// VIDEO FEEDBACK RECORDER
// ══════════════════════════════════════════
let mediaRecorder = null;
let recordedChunks = [];
let recordedBlob = null;
let stream = null;
let recordTimer = null;
let recordSeconds = 0;
let countdownTimer = null;
const MAX_SECONDS = 120; // 2-minute limit
const COUNTDOWN_SECONDS = 5;
const WARN_SECONDS_LEFT = 30;  // amber + "30 seconds left" notice
const FINAL_SECONDS_LEFT = 10; // red + "Recording stops in N" countdown
let stoppedAtLimit = false;

/* ── Full-screen recording ──
   From the start of the countdown until Stop, #videoScreen covers the whole
   page (CSS class is-fullscreen). Opening adds a browser history entry so
   the phone's back gesture is handled here instead of leaving the page:
   during the countdown it cancels; while recording it stops and keeps the
   clip. Closing from a button calls history.back() to remove that entry,
   and recFsIgnorePop skips the popstate that this causes. */
let recFsActive = false;
let recFsIgnorePop = false;
let recWarnHideTimer = null;
const videoScreenEl = () => document.getElementById('videoScreen');

function enterRecFullscreen() {
  if (recFsActive) return;
  recFsActive = true;
  videoScreenEl().classList.add('is-fullscreen');
  document.body.style.overflow = 'hidden';
  history.pushState({ recFs: true }, '');
}

function exitRecFullscreen() {
  if (!recFsActive) return;
  recFsActive = false;
  videoScreenEl().classList.remove('is-fullscreen', 'is-counting', 'is-recording', 'is-warn', 'is-final');
  document.body.style.overflow = '';
  clearRecWarning();
  if (history.state && history.state.recFs) { recFsIgnorePop = true; history.back(); }
}

window.addEventListener('popstate', () => {
  if (recFsIgnorePop) { recFsIgnorePop = false; return; }
  if (!recFsActive) return;
  if (mediaRecorder && mediaRecorder.state === 'recording') stopRecording();
  else cancelRecording();
});

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !recFsActive) return;
  if (mediaRecorder && mediaRecorder.state === 'recording') stopRecording();
  else cancelRecording();
});

window.cancelRecording = function () {
  resetVideoUI();
  document.getElementById('videoStatus').textContent = '';
};

/* ── Warnings as the 2-minute limit approaches ── */
function updateRecProgress(seconds) {
  const bar = document.getElementById('recProgressBar');
  if (bar) bar.style.width = Math.min(100, (seconds / MAX_SECONDS) * 100) + '%';
}

function updateRecWarning(seconds) {
  const left = MAX_SECONDS - seconds;
  const warn = left <= WARN_SECONDS_LEFT && left > FINAL_SECONDS_LEFT;
  const final = left <= FINAL_SECONDS_LEFT;
  const screen = videoScreenEl();
  const pill = document.getElementById('recIndicator');
  screen.classList.toggle('is-warn', warn);
  screen.classList.toggle('is-final', final);
  pill.classList.toggle('warn', warn);
  pill.classList.toggle('final', final);

  if (left === WARN_SECONDS_LEFT) {
    showRecWarning('<i class="bi bi-hourglass-split"></i> 30 seconds left', 4000);
    navigator.vibrate?.(120);
  } else if (final && left > 0) {
    showRecWarning(`<i class="bi bi-stopwatch"></i> Recording stops in <b>${left}</b>`, 0);
    if (left === FINAL_SECONDS_LEFT) navigator.vibrate?.([80, 60, 80]);
  }
}

// hideAfterMs = 0 keeps it on screen until replaced or cleared.
function showRecWarning(html, hideAfterMs) {
  const el = document.getElementById('recWarning');
  if (!el) return;
  const wasShown = el.classList.contains('show');
  el.innerHTML = html;
  el.classList.add('show');
  if (!wasShown) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
  clearTimeout(recWarnHideTimer);
  if (hideAfterMs) recWarnHideTimer = setTimeout(() => el.classList.remove('show'), hideAfterMs);
}

function clearRecWarning() {
  clearTimeout(recWarnHideTimer);
  document.getElementById('recWarning')?.classList.remove('show');
  document.getElementById('recIndicator')?.classList.remove('warn', 'final');
  videoScreenEl()?.classList.remove('is-warn', 'is-final');
  updateRecProgress(0);
}

// getUserMedia fails for several unrelated reasons; tell the visitor which one.
function cameraErrorMessage(err) {
  // Browsers hide mediaDevices entirely on non-HTTPS pages (localhost excepted).
  if (!window.isSecureContext) {
    return 'Recording only works on a secure (https://) page. Please open the site using https:// and try again.';
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return 'This browser does not support video recording. Please try the latest Chrome, Safari, Edge or Firefox.';
  }
  switch (err.name) {
    case 'NotAllowedError':
      return 'Camera or microphone access is blocked. Allow both for this site from the icon beside the web address, then reload the page. If they are already allowed, check that your device settings let this browser use them.';
    case 'NotFoundError':
      return 'No camera or microphone was found. Recording needs both, so please connect them and try again.';
    case 'NotReadableError':
    case 'AbortError':
      return 'Your camera or microphone could not be started. Please close other apps that may be using it (Zoom, Teams, FaceTime) and try again.';
    default:
      return 'The camera could not be started. Please reload the page and try again, or send written feedback instead.';
  }
}

// Offered on touch devices and on any phone/tablet-width screen. Checked each
// time rather than once at load, so resizing or rotating is picked up.
function canFlipCamera() {
  return window.matchMedia('(any-pointer: coarse), (max-width: 991px)').matches;
}
let flipButtonWanted = true; // false while recording or reviewing
let facingMode = 'user'; // 'user' = front, 'environment' = back

// Resolves to false if the back camera was asked for but the device has only one.
async function openCamera() {
  // A plain facingMode is a preference, not a requirement, so a device without
  // that camera still opens the one it has instead of failing.
  stream = await navigator.mediaDevices.getUserMedia({
    video: canFlipCamera() ? { facingMode } : true,
    audio: true,
  });
  // Trust what the device actually opened over what was asked for.
  const wanted = facingMode;
  const actual = stream.getVideoTracks()[0]?.getSettings?.().facingMode;
  if (actual === 'user' || actual === 'environment') {
    facingMode = actual;
  } else if (facingMode === 'environment') {
    // Webcams don't report a direction; with just one camera there is no back one.
    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    if (devices.filter(d => d.kind === 'videoinput').length === 1) facingMode = 'user';
  }
  document.getElementById('videoPreview').srcObject = stream;
  updateFlipButton();
  return facingMode === wanted;
}

function countdownStatus(gotCamera) {
  document.getElementById('videoStatus').textContent =
    gotCamera ? 'Get ready...' : 'No back camera found, so the front camera is being used. Get ready...';
}

// Both helpers tolerate the button being absent: a browser can run this script
// against an older cached index.html, and an error here would stop everything
// below it (including the feedback wall) from loading.
function updateFlipButton() {
  const label = document.getElementById('flipCameraLabel');
  if (label) label.textContent = facingMode === 'user' ? 'Front camera' : 'Back camera';
  // Mirror the live view for selfies only; a mirrored back camera looks wrong.
  document.getElementById('videoPreview').classList.toggle('no-mirror', facingMode === 'environment');
}

function showFlipButton(show) {
  flipButtonWanted = show;
  document.getElementById('btnFlipCamera')?.classList.toggle('d-none', !(show && canFlipCamera()));
}
window.addEventListener('resize', () => showFlipButton(flipButtonWanted));

// Works before recording and during the countdown. Not mid-recording:
// MediaRecorder stops when the stream's tracks are replaced.
window.flipCamera = async function () {
  facingMode = facingMode === 'user' ? 'environment' : 'user';
  updateFlipButton();
  if (!countdownTimer) return; // camera not open yet; Record will use the new choice

  clearInterval(countdownTimer);
  countdownTimer = null;
  const btn = document.getElementById('btnFlipCamera');
  btn.disabled = true;
  cleanupStream(); // phones can't open the second camera until the first is released
  try {
    countdownStatus(await openCamera());
    runCountdown(COUNTDOWN_SECONDS, beginActualRecording);
  } catch (err) {
    console.error('Could not switch camera:', err);
    resetVideoUI();
    document.getElementById('videoStatus').innerHTML = `<span class="text-danger">\u26a0\ufe0f ${cameraErrorMessage(err)}</span>`;
  } finally {
    btn.disabled = false;
  }
};

showFlipButton(true);

window.startRecording = async function () {
  const status = document.getElementById('videoStatus');
  let gotCamera;
  try {
    gotCamera = await openCamera();
  } catch (err) {
    console.error('Video recorder could not start:', err);
    status.innerHTML = `<span class="text-danger">\u26a0\ufe0f ${cameraErrorMessage(err)}</span>`;
    return;
  }

  const preview = document.getElementById('videoPreview');
  document.getElementById('videoPlaceholder').classList.add('d-none');
  document.getElementById('videoPlayback').classList.add('d-none');
  preview.classList.remove('d-none');

  // Hide the record button immediately so it can't be double-clicked while
  // the pre-roll countdown is running (mediaRecorder doesn't exist yet).
  document.getElementById('btnRecord').classList.add('d-none');
  countdownStatus(gotCamera);

  enterRecFullscreen();
  runCountdown(COUNTDOWN_SECONDS, beginActualRecording);
};

function runCountdown(seconds, onDone) {
  const overlay = document.getElementById('recCountdown');
  const numEl = document.getElementById('recCountdownNum');
  let remaining = seconds;

  overlay.classList.remove('d-none');
  videoScreenEl().classList.add('is-counting');
  numEl.textContent = remaining;
  restartCountdownPop(numEl);

  countdownTimer = setInterval(() => {
    remaining--;
    if (remaining <= 0) {
      clearInterval(countdownTimer);
      countdownTimer = null;
      overlay.classList.add('d-none');
      videoScreenEl().classList.remove('is-counting');
      onDone();
      return;
    }
    numEl.textContent = remaining;
    restartCountdownPop(numEl);
  }, 1000);
}

function restartCountdownPop(el) {
  el.style.animation = 'none';
  void el.offsetWidth; // force reflow so the animation replays each tick
  el.style.animation = '';
}

function beginActualRecording() {
  const status = document.getElementById('videoStatus');
  showFlipButton(false);
  recordedChunks = [];
  mediaRecorder = new MediaRecorder(stream, { mimeType: getSupportedMimeType() });
  mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunks.push(e.data); };
  mediaRecorder.onstop = handleRecordingStop;
  mediaRecorder.start();

  document.getElementById('btnStop').classList.remove('d-none');
  document.getElementById('btnRetake').classList.add('d-none');
  document.getElementById('btnSend').classList.add('d-none');

  document.getElementById('recIndicator').classList.remove('d-none');
  videoScreenEl().classList.add('is-recording');
  clearRecWarning();
  stoppedAtLimit = false;
  recordSeconds = 0;
  updateTimer();
  recordTimer = setInterval(() => {
    recordSeconds++;
    updateTimer();
    updateRecProgress(recordSeconds);
    updateRecWarning(recordSeconds);
    if (recordSeconds >= MAX_SECONDS) { stoppedAtLimit = true; stopRecording(); }
  }, 1000);

  status.textContent = '\ud83d\udd34 Recording...';
}

window.stopRecording = function () {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
  if (recordTimer) { clearInterval(recordTimer); recordTimer = null; }
  document.getElementById('recIndicator').classList.add('d-none');
};

function handleRecordingStop() {
  exitRecFullscreen();
  recordedBlob = new Blob(recordedChunks, { type: getSupportedMimeType() });
  const url = URL.createObjectURL(recordedBlob);

  const playback = document.getElementById('videoPlayback');
  const preview  = document.getElementById('videoPreview');
  preview.classList.add('d-none');
  preview.srcObject = null;
  playback.src = url;
  playback.classList.remove('d-none');

  cleanupStream();

  document.getElementById('btnRecord').classList.add('d-none');
  document.getElementById('btnStop').classList.add('d-none');
  document.getElementById('btnRetake').classList.remove('d-none');
  document.getElementById('btnSend').classList.remove('d-none');

  document.getElementById('videoStatus').innerHTML = stoppedAtLimit
    ? `\u23f1\ufe0f Reached the 2-minute limit, so recording stopped automatically. Preview above, then click <strong>send</strong> to post.`
    : `\u2705 Recorded ${formatTime(recordSeconds)}. Preview above, then click <strong>send</strong> to post.`;
  stoppedAtLimit = false;
}

window.retakeVideo = function () {
  resetVideoUI();
  document.getElementById('videoStatus').textContent = '';
};

// Quarter-star "Rate Us" picker for video feedback (js/stars.js). Required.
let vbRating = null;
document.addEventListener('DOMContentLoaded', () => {
  const el = document.getElementById('vbRatingInput');
  if (el && window.EpaStars) vbRating = EpaStars.input(el, { label: 'Rate us out of 5 stars' });
});

window.sendVideo = async function () {
  const name = document.getElementById('vbName').value.trim();
  const status = document.getElementById('videoStatus');

  if (!name) {
    status.innerHTML = '<span class="text-danger">Please enter your name above.</span>';
    return;
  }
  if (vbRating && !vbRating.get()) {
    status.innerHTML = '<span class="text-danger">Please choose a star rating above (you can tap part of a star for ¼, ½ or ¾).</span>';
    document.getElementById('vbRatingInput').focus();
    return;
  }
  if (!recordedBlob) {
    status.innerHTML = '<span class="text-danger">Please record a video first.</span>';
    return;
  }

  const btn = document.getElementById('btnSend');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span>';

  const formData = new FormData();
  formData.append('name', name);
  formData.append('video', recordedBlob, `feedback_${Date.now()}.webm`);
  formData.append('duration', recordSeconds);
  if (vbRating && vbRating.get()) formData.append('rating', vbRating.get());

  try {
    const res = await fetch(`${API_BASE}/feedback/video`, {
      method: 'POST',
      body: formData,
    });
    if (res.ok) {
      showToast('\ud83c\udfac Video feedback sent! Thank you \ud83d\ude4f', 'success');
      resetVideoUI();
      document.getElementById('vbName').value = '';
      if (vbRating) vbRating.set(null);
      status.innerHTML = '<span class="text-success">\u2705 Sent successfully! It will appear on the site once approved.</span>';
    } else {
      const data = await res.json().catch(() => ({}));
      status.innerHTML = `<span class="text-danger">${data.detail || 'Something went wrong sending your video. Please try again.'}</span>`;
    }
  } catch {
    status.innerHTML = '<span class="text-danger">Could not reach the server. Please try again.</span>';
  }

  btn.disabled = false;
  btn.innerHTML = '<i class="bi bi-send-fill"></i>';
};

function resetVideoUI() {
  if (recordTimer) { clearInterval(recordTimer); recordTimer = null; }
  if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
  cleanupStream();
  recordedBlob = null;
  recordedChunks = [];
  recordSeconds = 0;

  document.getElementById('videoPlaceholder').classList.remove('d-none');
  document.getElementById('videoPreview').classList.add('d-none');
  document.getElementById('videoPlayback').classList.add('d-none');
  document.getElementById('recIndicator').classList.add('d-none');
  document.getElementById('recCountdown').classList.add('d-none');
  document.getElementById('btnRecord').classList.remove('d-none');
  document.getElementById('btnStop').classList.add('d-none');
  document.getElementById('btnRetake').classList.add('d-none');
  document.getElementById('btnSend').classList.add('d-none');
  showFlipButton(true);
  exitRecFullscreen();
}

function cleanupStream() {
  if (stream) {
    stream.getTracks().forEach(t => t.stop());
    stream = null;
  }
}

function getSupportedMimeType() {
  const types = ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4'];
  for (const t of types) { if (MediaRecorder.isTypeSupported(t)) return t; }
  return 'video/webm';
}

function updateTimer() {
  const el = document.getElementById('recTimer');
  if (el) el.textContent = formatTime(recordSeconds);
}
function formatTime(s) {
  return String(Math.floor(s/60)).padStart(2,'0') + ':' + String(s%60).padStart(2,'0');
}


/* ── Carousel auto-play ── */
document.addEventListener('DOMContentLoaded', function () {

  var carouselEl = document.getElementById('eventCarousel');
  if (carouselEl) {
    var carousel = new bootstrap.Carousel(carouselEl, { interval: 4500, ride: 'carousel', wrap: true });
    carousel.cycle();
  }

  /* ── Feedback Wall ── */
  const API = window.location.port === '80' || window.location.port === '' ? '/api' : 'http://localhost:8000';
  const POSTIT_COLORS = ['#fff176','#f8bbd0','#b3e5fc','#c8e6c9','#ffe0b2','#d1c4e9'];
  const ROTATIONS = [-3, 2, -1.5, 3, -2, 1.5];
  const POSTITS_PER_PAGE = 6;
  const VIDEOS_PER_PAGE = 8;   // 4 down each side of the board
  let allPostits = [];
  let postitsPage = 0;
  let allVideos = [];
  let videosPage = 0;

  async function loadFeedbackWall() {
    try {
      const wRes = await fetch(`${API}/feedback/approved?limit=50`);
      const wData = await wRes.json();
      allPostits = Array.isArray(wData) ? wData : (wData.feedbacks || wData.data || []);
      postitsPage = 0;
      renderPostitsPage();
    } catch(e) {
      allPostits = [];
      renderPostitsPage();
    }

    try {
      const vRes = await fetch(`${API}/feedback/video/approved?limit=50`);
      const vData = await vRes.json();
      allVideos = Array.isArray(vData) ? vData : (vData.feedbacks || vData.data || []);
      videosPage = 0;
      renderVideosPage();
    } catch(e) {
      allVideos = [];
      renderVideosPage();
    }

    loadRatingSummary();
    lockWallHeight();
    // Web fonts (Permanent Marker, DM Sans) can finish loading after the
    // first measurement and change how tall the notes are, so measure again.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(lockWallHeight);
  }

  // Overall rating under "Voices of Our Patrons". Hidden until at least
  // RATING_SUMMARY_MIN ratings exist, so it never shows "5.0 from 1 patron".
  const RATING_SUMMARY_MIN = 5;
  async function loadRatingSummary() {
    const el = document.getElementById('patronRating');
    if (!el || !window.EpaStars) return;
    try {
      const res = await fetch(`${API}/feedback/rating-summary`);
      if (!res.ok) return;
      const { average, count } = await res.json();
      if (average == null || !count || count < RATING_SUMMARY_MIN) { el.hidden = true; return; }
      const shown = (Math.round(average * 10) / 10).toFixed(1);       // 4.6
      const stars = Math.round(average * 4) / 4;                     // nearest quarter star
      el.innerHTML =
        `${EpaStars.html(stars)}` +
        `<span class="patron-rating-score">${shown}<span class="patron-rating-out"> / 5</span></span>` +
        `<span class="patron-rating-count">from ${count} patron rating${count === 1 ? '' : 's'}</span>`;
      el.setAttribute('aria-label', `Rated ${shown} out of 5 by ${count} patrons`);
      el.setAttribute('role', 'img');
      el.hidden = false;
    } catch { el.hidden = true; }
  }

  /* Keep the board the same size on every page. Each page's notes have
     different lengths, so without this the board (and the whole section)
     grows and shrinks whenever you change page. This renders every post-it
     page once, synchronously (no paint in between, so nothing flickers),
     records the tallest, restores the page you were on, and holds the board
     at that min-height. (The board, not the whole layout: on phones the
     layout is one column, and a min-height there would spread blank space
     around the video strips. On desktop the measured board height already
     includes any stretch from the taller video columns beside it.) Shorter pages then sit centred on the board
     (align-content: center on .fbwall-postits). Videos aren't cycled here,
     since that would reload the YouTube iframes; page 1 of the videos is the
     fullest and is what's showing at load, and if a later video page is ever
     taller the video pagination handlers raise the lock once (growWallLock). */
  let wallLockedHeight = 0;
  function lockWallHeight() {
    const board = document.getElementById('fbPostits');
    if (!board) return;
    board.style.minHeight = '';
    const savedPage = postitsPage;
    const totalPages = Math.max(1, Math.ceil(allPostits.length / POSTITS_PER_PAGE));
    let max = 0;
    for (let p = 0; p < totalPages; p++) {
      postitsPage = p;
      renderPostitsPage();
      max = Math.max(max, board.offsetHeight);
    }
    postitsPage = savedPage;
    renderPostitsPage();
    wallLockedHeight = max;
    board.style.minHeight = max + 'px';
  }

  function growWallLock() {
    const board = document.getElementById('fbPostits');
    if (!board) return;
    if (board.offsetHeight > wallLockedHeight) {
      wallLockedHeight = board.offsetHeight;
      board.style.minHeight = wallLockedHeight + 'px';
    }
  }

  // The tallest page depends on the screen width (columns, text wrapping),
  // so re-measure after the window stops resizing (e.g. phone rotation).
  let wallResizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(wallResizeTimer);
    wallResizeTimer = setTimeout(lockWallHeight, 200);
  });

  function renderVideosPage() {
    const totalPages = Math.max(1, Math.ceil(allVideos.length / VIDEOS_PER_PAGE));
    videosPage = Math.min(videosPage, totalPages - 1);
    const pageItems = allVideos.slice(videosPage * VIDEOS_PER_PAGE, videosPage * VIDEOS_PER_PAGE + VIDEOS_PER_PAGE);
    const perSide = VIDEOS_PER_PAGE / 2;
    renderVideos(pageItems.slice(0, perSide), 'fbVideosLeft');
    renderVideos(pageItems.slice(perSide, VIDEOS_PER_PAGE), 'fbVideosRight');

    const pagination = document.getElementById('fbVideosPagination');
    pagination.classList.toggle('d-none', allVideos.length <= VIDEOS_PER_PAGE);
    document.getElementById('fbVideosPageIndicator').textContent = `${videosPage + 1} / ${totalPages}`;
    document.getElementById('fbVideosPrev').disabled = videosPage === 0;
    document.getElementById('fbVideosNext').disabled = videosPage >= totalPages - 1;
    updatePaginationDivider();
  }

  function updatePaginationDivider() {
    const videosVisible = !document.getElementById('fbVideosPagination').classList.contains('d-none');
    const postitsVisible = !document.getElementById('fbPostitsPagination').classList.contains('d-none');
    document.getElementById('fbwallPaginationDivider').classList.toggle('d-none', !(videosVisible && postitsVisible));
  }

  document.getElementById('fbVideosPrev')?.addEventListener('click', () => {
    if (videosPage > 0) { videosPage--; renderVideosPage(); growWallLock(); }
  });
  document.getElementById('fbVideosNext')?.addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(allVideos.length / VIDEOS_PER_PAGE));
    if (videosPage < totalPages - 1) { videosPage++; renderVideosPage(); growWallLock(); }
  });

  function renderPostitsPage() {
    const totalPages = Math.max(1, Math.ceil(allPostits.length / POSTITS_PER_PAGE));
    postitsPage = Math.min(postitsPage, totalPages - 1);
    const pageItems = allPostits.slice(postitsPage * POSTITS_PER_PAGE, postitsPage * POSTITS_PER_PAGE + POSTITS_PER_PAGE);
    renderPostits(pageItems);

    const pagination = document.getElementById('fbPostitsPagination');
    pagination.classList.toggle('d-none', allPostits.length <= POSTITS_PER_PAGE);
    document.getElementById('fbPostitsPageIndicator').textContent = `${postitsPage + 1} / ${totalPages}`;
    document.getElementById('fbPostitsPrev').disabled = postitsPage === 0;
    document.getElementById('fbPostitsNext').disabled = postitsPage >= totalPages - 1;
    updatePaginationDivider();
  }

  document.getElementById('fbPostitsPrev')?.addEventListener('click', () => {
    if (postitsPage > 0) { postitsPage--; renderPostitsPage(); }
  });
  document.getElementById('fbPostitsNext')?.addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(allPostits.length / POSTITS_PER_PAGE));
    if (postitsPage < totalPages - 1) { postitsPage++; renderPostitsPage(); }
  });

  // Feedback text comes from the public, so escape it before it goes into
  // innerHTML: a note containing <tags> is then shown as text, not run as code.
  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function postitHTML(fb, i) {
    const name = fb.name || fb.fbname || 'Anonymous';
    const event = fb.event || fb.fbevent;
    const message = fb.message || fb.fbmessage || fb.feedback || '';
    return `
      <div class="postit" style="background:${POSTIT_COLORS[i % POSTIT_COLORS.length]};transform:rotate(${ROTATIONS[i % ROTATIONS.length]}deg);">
        <div class="postit-pin"></div>
        ${fb.rating != null && window.EpaStars ? `<div class="postit-stars">${EpaStars.html(fb.rating)}</div>` : ''}
        <div class="postit-meta">
          <span class="postit-name">${esc(name)}</span>
          ${event ? `<span class="postit-event">${esc(event)}</span>` : ''}
        </div>
        <p class="postit-text">"${esc(message)}"</p>
      </div>`;
  }

  function renderPostits(items) {
    const el = document.getElementById('fbPostits');
    if (!items.length) {
      el.innerHTML = '<div class="fbwall-empty"><i class="bi bi-chat-heart"></i><p>Be the first to share your feedback!</p></div>';
      return;
    }
    // The expand button is absolutely positioned, so it doesn't take a grid cell.
    el.innerHTML =
      '<button type="button" class="fbwall-expand" aria-label="View the Wall of Applause full screen" title="Full screen"><i class="bi bi-arrows-fullscreen"></i></button>' +
      items.map(postitHTML).join('');
  }

  // Each card is a YouTube thumbnail with a play button, not a live player.
  // Clicking opens the full-screen player. (This also avoids loading up to 8
  // YouTube iframes at once just to show the wall.)
  function renderVideos(items, containerId) {
    const el = document.getElementById(containerId);
    if (!items.length) {
      el.innerHTML = '<div class="fbwall-empty-video"><i class="bi bi-camera-video"></i><p>No videos yet</p></div>';
      return;
    }
    el.innerHTML = items.map(fb => {
      const videoId = encodeURIComponent(fb.youtube_video_id || '');
      const name = esc(fb.name || 'Anonymous');
      const rating = fb.rating != null ? Number(fb.rating) : '';
      return `
      <button type="button" class="fbwall-video-card" data-video-id="${videoId}" data-name="${name}" data-rating="${rating}" aria-label="Play video feedback from ${name}">
        <div class="fbwall-video-thumb ratio ratio-16x9">
          <img src="https://i.ytimg.com/vi/${videoId}/hqdefault.jpg" alt="" loading="lazy">
          <span class="fbwall-video-play"><i class="bi bi-play-fill"></i></span>
        </div>
        <div class="fbwall-video-meta">
          <span class="fbwall-video-name">${name}</span>
          ${rating !== '' && window.EpaStars ? `<span class="fbwall-video-stars">${EpaStars.html(rating)}</span>` : ''}
        </div>
      </button>`;
    }).join('');
  }

  /* ── Full-screen views: the whole Wall of Applause, and a video player ──
     Opening one adds a browser history entry, so the phone's back gesture
     (or the browser Back button) closes it and returns to the page instead of
     leaving the site. The on-screen Close/Back buttons, the Esc key and a
     click on the dark backdrop all go through history.back() for the same
     reason, so there's only one code path that actually closes an overlay
     (the popstate handler). */
  const wallOverlay = document.getElementById('fbWallOverlay');
  const wallOverlayBoard = document.getElementById('fbWallOverlayBoard');
  const videoOverlay = document.getElementById('fbVideoOverlay');
  const videoFrameWrap = document.getElementById('fbVideoFrameWrap');
  let overlayReturnFocus = null;

  function openOverlay(overlay, focusEl) {
    overlayReturnFocus = document.activeElement;
    overlay.hidden = false;
    document.body.style.overflow = 'hidden';   // stop the page scrolling underneath
    history.pushState({ fbOverlay: overlay.id }, '');
    focusEl.focus();
  }

  function hideOverlays() {
    let wasOpen = false;
    [wallOverlay, videoOverlay].forEach(o => { if (o && !o.hidden) { o.hidden = true; wasOpen = true; } });
    if (videoFrameWrap) videoFrameWrap.innerHTML = '';   // removing the player stops the video
    if (!wasOpen) return;
    document.body.style.overflow = '';
    overlayReturnFocus?.focus?.();
  }

  function requestCloseOverlay() {
    if (history.state && history.state.fbOverlay) history.back();   // popstate then hides it
    else hideOverlays();
  }

  window.addEventListener('popstate', hideOverlays);

  function openWallFullscreen() {
    if (!wallOverlay || !allPostits.length) return;
    wallOverlayBoard.innerHTML = allPostits.map(postitHTML).join('');
    wallOverlayBoard.scrollTop = 0;
    openOverlay(wallOverlay, document.getElementById('fbWallOverlayClose'));
  }

  function openVideoFullscreen(videoId, name, rating) {
    if (!videoOverlay || !videoId) return;
    // A brand-new iframe each time, removed again on close. Changing the src
    // of an existing iframe adds an entry to the browser's history, and then
    // Back would step back inside the player instead of closing it.
    videoFrameWrap.innerHTML = `<iframe src="https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1" title="Video feedback" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
    document.getElementById('fbVideoCaption').textContent = name ? `Feedback from ${name}` : '';
    const r = rating === '' || rating == null ? null : parseFloat(rating);
    document.getElementById('fbVideoStars').innerHTML = r != null && window.EpaStars ? EpaStars.html(r) : '';
    openOverlay(videoOverlay, document.getElementById('fbVideoBack'));
  }

  document.addEventListener('click', e => {
    if (e.target.closest('.fbwall-expand')) { openWallFullscreen(); return; }
    const card = e.target.closest('.fbwall-video-card[data-video-id]');
    if (card) { openVideoFullscreen(card.dataset.videoId, card.dataset.name, card.dataset.rating); return; }
    if (e.target.closest('#fbWallOverlayClose, #fbVideoBack')) { requestCloseOverlay(); return; }
    // Click on the dark backdrop itself (not on the board/video) also closes.
    if (e.target === wallOverlay || e.target === videoOverlay) requestCloseOverlay();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && ((wallOverlay && !wallOverlay.hidden) || (videoOverlay && !videoOverlay.hidden))) {
      requestCloseOverlay();
    }
  });

  loadFeedbackWall();
});

/* ===== THEME TOGGLE (light / dark) =====
   The initial theme is already applied by the inline script in <head>
   (so there's no flash); this only wires up the switch. Once the visitor
   clicks it, their choice is saved in localStorage 'epa_theme'; until then
   the site keeps following the device's light/dark setting live. */
(function () {
  const root = document.documentElement;
  const KEY = 'epa_theme';
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function apply(theme) {
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-bs-theme', theme);
    const btn = document.getElementById('themeToggle');
    if (btn) {
      const dark = theme === 'dark';
      btn.setAttribute('aria-checked', String(dark));
      btn.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
    }
  }

  function saved() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }

  function init() {
    apply(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
    const btn = document.getElementById('themeToggle');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      apply(next);
      try { localStorage.setItem(KEY, next); } catch (e) {}
    });
  }

  if (mq) {
    const onChange = (e) => { if (!saved()) apply(e.matches ? 'dark' : 'light'); };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
