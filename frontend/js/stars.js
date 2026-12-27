/* ===== STAR RATINGS (shared by index.html and admin.html) =====
   Ratings are 1–5 in quarter-star steps (1, 1.25 … 5), matching the
   backend's FeedbackCreate / FeedbackRatingUpdate validation.

   EpaStars.html(rating)          → read-only star markup (or '' if no rating)
   EpaStars.input(el, options)    → turns el into a quarter-star picker
       options: { value, onChange(value), onCommit(value), label }
       returns { get(), set(value) }

   Each star is a grey star with a gold copy on top, clipped to the star's
   fill (0–100%), so 3.75 shows three full stars and one three-quarter star. */
(function () {
  const MIN = 1, MAX = 5, STEP = 0.25;

  function clamp(v) { return Math.min(MAX, Math.max(MIN, v)); }
  function snap(v)  { return clamp(Math.round(v / STEP) * STEP); }
  function fmt(v)   { return (Math.round(v * 100) / 100).toString(); }

  function starsInner(rating) {
    let out = '';
    for (let i = 0; i < 5; i++) {
      const fill = Math.max(0, Math.min(1, (rating || 0) - i)) * 100;
      out += '<span class="epa-star"><i class="bi bi-star-fill epa-star-base"></i>' +
             '<span class="epa-star-fill" style="width:' + fill + '%"><i class="bi bi-star-fill"></i></span></span>';
    }
    return out;
  }

  function html(rating) {
    if (rating == null || isNaN(rating)) return '';
    return '<span class="epa-stars" role="img" aria-label="Rated ' + fmt(rating) + ' out of 5">' +
           starsInner(rating) + '</span>';
  }

  function input(el, opts) {
    opts = opts || {};
    let value = opts.value != null ? snap(opts.value) : null;

    el.classList.add('epa-stars-input');
    el.setAttribute('role', 'slider');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-valuemin', MIN);
    el.setAttribute('aria-valuemax', MAX);
    el.setAttribute('aria-label', opts.label || 'Rating out of 5 stars');
    el.innerHTML = '<span class="epa-stars epa-stars-lg">' + starsInner(0) + '</span>' +
                   '<span class="epa-stars-value"></span>';
    const starsEl = el.querySelector('.epa-stars');
    const valueEl = el.querySelector('.epa-stars-value');

    function paint(v, preview) {
      starsEl.innerHTML = starsInner(v || 0);
      valueEl.textContent = v ? fmt(v) + ' / 5' : 'Tap to rate';
      el.classList.toggle('is-preview', !!preview);
    }
    function set(v, commit) {
      value = v == null ? null : snap(v);
      el.setAttribute('aria-valuenow', value || 0);
      el.setAttribute('aria-valuetext', value ? fmt(value) + ' out of 5 stars' : 'Not rated');
      paint(value, false);
      if (opts.onChange) opts.onChange(value);
      if (commit && opts.onCommit) opts.onCommit(value);
    }
    // Pointer position across the five stars → value in quarter steps.
    // ceil() so touching any part of a quarter selects that quarter.
    function fromPointer(e) {
      const r = starsEl.getBoundingClientRect();
      const frac = (e.clientX - r.left) / r.width;
      return clamp(Math.ceil(frac * 5 / STEP - 1e-6) * STEP);
    }

    starsEl.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') paint(fromPointer(e), true); });
    starsEl.addEventListener('pointerleave', () => paint(value, false));
    starsEl.addEventListener('click', e => set(fromPointer(e), true));

    let keyTimer = null;
    el.addEventListener('keydown', e => {
      let v = value || 0;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') v = v ? v + STEP : MIN;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') v = v ? v - STEP : MIN;
      else if (e.key === 'Home') v = MIN;
      else if (e.key === 'End') v = MAX;
      else return;
      e.preventDefault();
      set(v, false);
      // Commit once the keys stop, so the admin page doesn't save every step.
      clearTimeout(keyTimer);
      keyTimer = setTimeout(() => { if (opts.onCommit) opts.onCommit(value); }, 700);
    });

    set(value, false);
    return { get: () => value, set: v => set(v, false) };
  }

  window.EpaStars = { html, input };
})();
