export function applyTheme(t) {
  document.documentElement.dataset.theme = t
  try { localStorage.setItem('bva-theme', t) } catch {}
  window.dispatchEvent(new Event('themechange'))
}
export function initTheme() {
  let t = 'light'
  try { t = localStorage.getItem('bva-theme') || 'light' } catch {}
  document.documentElement.dataset.theme = t
}

import { useEffect, useState } from 'react'
export function useTheme() {
  const [t, setT] = useState(() => document.documentElement.dataset.theme || 'light')
  useEffect(() => {
    const on = () => setT(document.documentElement.dataset.theme || 'light')
    window.addEventListener('themechange', on)
    return () => window.removeEventListener('themechange', on)
  }, [])
  return t
}
