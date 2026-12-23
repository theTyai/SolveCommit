/** Small helpers shared by the popup and the setup page. */
import { browser } from 'wxt/browser';

export const $ = (id) => document.getElementById(id);
export const send = (message) => void browser.runtime.sendMessage(message).catch(() => {});
export const now = () => Math.floor(Date.now() / 1000);
export const clock = (ts) => new Date(ts * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** el('a', { href, className }, child, 'text'). Text is always set as text, never as HTML. */
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== ''));
  return node;
}

export function meter(done, total) {
  const bar = el('div', { className: `meter${total && done >= total ? ' full' : ''}`, ariaHidden: 'true' }, el('i'));
  bar.style.setProperty('--part', total ? String(done / total) : '0');
  return bar;
}

/** Links and buttons that leave the page open in a new tab, without handing over the opener. */
export const outside = { target: '_blank', rel: 'noreferrer' };
