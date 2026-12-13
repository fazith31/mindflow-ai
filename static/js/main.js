/**
 * MindFlow AI shared frontend utilities:
 * - Reduced motion detection
 * - CSRF helper for DRF / Django POST requests
 * - Toast notifications
 * - Animated counters & GSAP ScrollTrigger reveals
 * - Floating ambient particle canvas
 */

window.MindFlow = (() => {
  const prefersReducedMotion = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function getCookie(name) {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return parts.pop().split(';').shift();
    return '';
  }

  function getCSRFToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    return (meta && meta.content) || getCookie('csrftoken');
  }

  async function apiFetch(url, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      'X-CSRFToken': getCSRFToken(),
      ...(options.headers || {}),
    };
    const response = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers,
    });
    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await response.json() : await response.text();
    if (!response.ok) {
      const msg = (payload && (payload.error || payload.detail)) || `Request failed (${response.status})`;
      throw new Error(msg);
    }
    return payload;
  }

  function showToast(message, type = 'info') {
    const root = document.getElementById('toast-container');
    if (!root) return;
    const colors = {
      info: 'border-cyan-400/40 bg-slate-900/95 text-cyan-100',
      success: 'border-emerald-400/40 bg-slate-900/95 text-emerald-100',
      error: 'border-rose-400/40 bg-slate-900/95 text-rose-100',
    };
    const el = document.createElement('div');
    el.className = `pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl border backdrop-blur-xl shadow-2xl text-sm font-medium transition-all duration-300 ${colors[type] || colors.info}`;
    el.innerHTML = `<span class="w-2 h-2 rounded-full ${type === 'error' ? 'bg-rose-400' : type === 'success' ? 'bg-emerald-400' : 'bg-cyan-400'}"></span><span></span>`;
    el.querySelector('span:last-child').textContent = message;
    root.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(() => el.remove(), 300);
    }, 3200);
  }

  async function copyText(text, label = 'Copied to clipboard!') {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label, 'success');
    } catch {
      showToast('Copy failed — please select text manually.', 'error');
    }
  }

  function animateCounter(el, targetValue, duration = 1100) {
    const target = Number(targetValue) || 0;
    if (prefersReducedMotion()) {
      el.textContent = target.toLocaleString();
      return;
    }
    const start = 0;
    const startTime = performance.now();
    const isFloat = String(targetValue).includes('.');
    function tick(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = start + (target - start) * eased;
      el.textContent = isFloat ? current.toFixed(1) : Math.round(current).toLocaleString();
      if (progress < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function initCounters() {
    const counters = document.querySelectorAll('[data-counter]');
    if (!counters.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const el = entry.target;
            animateCounter(el, el.dataset.counter);
            observer.unobserve(el);
          }
        });
      },
      { threshold: 0.25 }
    );
    counters.forEach((c) => observer.observe(c));
  }

  function initGSAPReveals() {
    if (prefersReducedMotion() || typeof window.gsap === 'undefined') return;
    if (typeof window.ScrollTrigger !== 'undefined') {
      window.gsap.registerPlugin(window.ScrollTrigger);
    }
    document.querySelectorAll('.reveal-up').forEach((el) => {
      window.gsap.from(el, {
        y: 26,
        opacity: 0,
        duration: 0.7,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: typeof window.ScrollTrigger !== 'undefined'
          ? { trigger: el, start: 'top 88%', once: true }
          : undefined,
      });
    });
  }

  function initAmbientParticles() {
    const canvas = document.getElementById('ambient-particles');
    if (!canvas || prefersReducedMotion()) return;
    const ctx = canvas.getContext('2d');
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const count = Math.min(36, Math.floor(width / 42));
    const particles = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
      r: Math.random() * 1.8 + 0.6,
      alpha: Math.random() * 0.4 + 0.15,
    }));

    let rafId = null;
    function draw() {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(56, 189, 248, ${p.alpha})`;
        ctx.fill();
      }
      rafId = requestAnimationFrame(draw);
    }
    draw();

    window.addEventListener('resize', () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && rafId) cancelAnimationFrame(rafId);
      else if (!document.hidden) draw();
    });
  }

  function initMobileMenu() {
    const toggle = document.getElementById('mobile-menu-btn');
    const drawer = document.getElementById('mobile-menu-drawer');
    if (!toggle || !drawer) return;
    toggle.addEventListener('click', () => {
      const open = drawer.classList.toggle('hidden');
      toggle.setAttribute('aria-expanded', String(!open));
    });
  }

  function initAccordions() {
    document.querySelectorAll('.accordion-trigger').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = btn.closest('.accordion-item');
        if (!item) return;
        const isOpen = item.classList.toggle('open');
        btn.setAttribute('aria-expanded', String(isOpen));
        const icon = btn.querySelector('.accordion-icon');
        if (icon) icon.style.transform = isOpen ? 'rotate(180deg)' : 'rotate(0deg)';
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initMobileMenu();
    initAccordions();
    initCounters();
    initGSAPReveals();
    initAmbientParticles();
  });

  return {
    prefersReducedMotion,
    getCSRFToken,
    apiFetch,
    showToast,
    copyText,
    animateCounter,
  };
})();
