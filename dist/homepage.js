import './chapter-motion.js';
import { COMPACT_VIEWPORT } from './chapter-timeline.js';

const menuToggle = document.querySelector('#menu-toggle');
const primaryNav = document.querySelector('#primary-nav');
const compactViewport = matchMedia(COMPACT_VIEWPORT);

function closeMenu() {
  primaryNav.classList.remove('open');
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-label', '打开导航');
}

menuToggle.addEventListener('click', () => {
  const open = menuToggle.getAttribute('aria-expanded') !== 'true';
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? '关闭导航' : '打开导航');
  primaryNav.classList.toggle('open', open);
});

primaryNav.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
document.addEventListener('click', event => { if (!event.target.closest('.header')) closeMenu(); });
addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    const wasOpen = primaryNav.classList.contains('open');
    closeMenu();
    if (wasOpen) menuToggle.focus();
  }
});
compactViewport.addEventListener('change', () => { if (!compactViewport.matches) closeMenu(); });

const copyButton = document.querySelector('#copy-email');
const copyLabel = copyButton.querySelector('[data-copy-text]');
const copyStatus = document.querySelector('#copy-status');
let copyResetTimer = 0;

function fallbackCopyText(text) {
  const input = document.createElement('textarea');
  input.value = text;
  input.setAttribute('readonly', '');
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  input.select();
  const ok = document.execCommand('copy');
  input.remove();
  if (!ok) throw new Error('Copy failed');
}

copyButton.addEventListener('click', async () => {
  clearTimeout(copyResetTimer);
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText('forestbritney2@gmail.com');
    } else {
      fallbackCopyText('forestbritney2@gmail.com');
    }
    copyStatus.textContent = '邮箱已复制，期待收到你的来信。';
    if (copyLabel) copyLabel.textContent = '已复制';
    copyButton.classList.add('copied');
    copyResetTimer = setTimeout(() => {
      if (copyLabel) copyLabel.textContent = '复制邮箱';
      copyButton.classList.remove('copied');
    }, 3200);
  } catch {
    copyStatus.textContent = '浏览器未允许复制，请直接点击“写一封信”或手动复制上方邮箱。';
  }
});
