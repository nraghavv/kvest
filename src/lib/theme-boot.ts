export const DEFAULT_THEME = "kvest" as const;
export const THEME_KEY = "kvest-theme";
const KEY = THEME_KEY;

/** Inline script for <head>: applies the saved theme before first paint (no flash). */
export const THEME_BOOT = `(function(){try{var t=localStorage.getItem('${KEY}');if(!/^(nta|kvest|emerald|dusk)$/.test(t||''))t='${DEFAULT_THEME}';document.documentElement.dataset.theme=t;var m={nta:'#f3f5f9',kvest:'#05081a',emerald:'#06100e',dusk:'#0f0b0a'}[t];var e=document.querySelector('meta[name=theme-color]');if(e)e.setAttribute('content',m);}catch(e){document.documentElement.dataset.theme='${DEFAULT_THEME}';}})();`;

