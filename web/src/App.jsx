import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { PANELS } from './content/panels.js'
import { STUDENTS } from './content/team.js'
import { applyTheme } from './lib/theme.js'
import { Intro, StudentPanel, Thanks, slideCount } from './components/Panels.jsx'

const parseHash = () => {
  const [id, sl] = window.location.hash.slice(1).split('/')
  const index = Math.max(0, PANELS.findIndex((p) => p.id === id))
  const slide = Math.max(0, Math.min(slideCount(PANELS[index]) - 1, Number(sl) || 0))
  return { index, slide }
}
const hashOf = (i, sl) => `#${PANELS[i].id}${sl ? `/${sl}` : ''}`
const subtitle = (p) => (p.kind === 'student' ? STUDENTS[p.n - 1].name : null)

export default function App() {
  const [pos, setPos] = useState(parseHash)
  const { index, slide } = pos
  const [scrollPct, setScrollPct] = useState(0)
  const [isFull, setIsFull] = useState(false)
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'dark')
  const toggleTheme = () => setTheme((t) => { const n = t === 'dark' ? 'light' : 'dark'; applyTheme(n); return n })
  const mainRef = useRef(null)
  const panel = PANELS[index]

  const total = slideCount(PANELS[index])
  const goTo = useCallback((i, sl) => {
    const ni = Math.max(0, Math.min(PANELS.length - 1, i))
    const nsl = Math.max(0, Math.min(slideCount(PANELS[ni]) - 1, sl))
    setPos({ index: ni, slide: nsl })
    window.history.replaceState(null, '', hashOf(ni, nsl))
    mainRef.current?.scrollTo({ top: 0 })
  }, [])
  const go = useCallback((i) => goTo(i, 0), [goTo])
  const next = useCallback(() => {
    if (slide < slideCount(PANELS[index]) - 1) goTo(index, slide + 1)
    else if (index < PANELS.length - 1) goTo(index + 1, 0)
  }, [index, slide, goTo])
  const prev = useCallback(() => {
    if (slide > 0) goTo(index, slide - 1)
    else if (index > 0) goTo(index - 1, slideCount(PANELS[index - 1]) - 1)
  }, [index, slide, goTo])
  const atStart = index === 0 && slide === 0
  const atEnd = index === PANELS.length - 1 && slide === total - 1

  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target.tagName
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag) || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); next() }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev() }
      if (e.key === 'f' || e.key === 'F') toggleFull()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next, prev])

  useEffect(() => {
    const onHash = () => {
      setPos(parseHash()); mainRef.current?.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    const onFs = () => setIsFull(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  const onScroll = (e) => {
    const el = e.currentTarget
    const max = el.scrollHeight - el.clientHeight
    setScrollPct(max > 0 ? el.scrollTop / max : 0)
  }
  const progress = (PANELS.slice(0, index).reduce((a, p) => a + slideCount(p), 0) + slide) / (PANELS.reduce((a, p) => a + slideCount(p), 0) - 1 || 1)

  return (
    <div className="flex h-screen overflow-hidden">
      <div className="relative z-30 w-[84px] shrink-0">
      <aside className="group absolute inset-y-0 left-0 flex w-[84px] flex-col overflow-hidden border-r border-night-700 bg-night-900 transition-[width,box-shadow] duration-300 ease-out hover:w-[340px] hover:shadow-[12px_0_40px_-12px_rgba(0,0,0,0.45)] focus-within:w-[340px] focus-within:shadow-[12px_0_40px_-12px_rgba(0,0,0,0.45)]">
        <div className="flex h-[84px] shrink-0 flex-col justify-center overflow-hidden whitespace-nowrap border-b border-night-700 px-0 text-center transition-[padding] duration-200 group-hover:px-5 group-hover:text-left group-focus-within:px-5 group-focus-within:text-left">
          <div className="text-xs font-semibold tracking-[0.2em] text-taxi-ink">BVA<span className="hidden group-hover:inline group-focus-within:inline"> SUNUM</span></div>
          <div className="hidden text-lg font-bold leading-tight group-hover:block group-focus-within:block">Büyük Veri Analitiği</div>
        </div>
        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-3" aria-label="Paneller">
          {PANELS.map((p, i) => {
            const active = i === index
            return (
              <button key={p.id} type="button" onClick={() => go(i)} aria-current={active ? 'page' : undefined}
                className={`mb-1 flex w-full items-center justify-center whitespace-nowrap gap-3 rounded-xl px-0 py-2 text-left transition group-hover:justify-start group-hover:px-3 group-focus-within:justify-start group-focus-within:px-3 ${active ? 'bg-taxi text-on-taxi' : 'text-ink-muted hover:bg-night-800 hover:text-ink'}`}>
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold ${active ? 'bg-on-taxi text-taxi' : 'bg-night-800 text-ink-faint'}`}>{i + 1}</span>
                <span className="hidden min-w-0 group-hover:block group-focus-within:block">
                  <span className="block truncate text-[0.95rem] font-semibold">{p.short}</span>
                  {p.kind === 'student' && <span className={`block text-xs leading-snug ${active ? 'text-on-taxi/70' : 'text-ink-faint'}`}>{STUDENTS[p.n - 1].name}</span>}
                </span>
              </button>
            )
          })}
        </nav>
        <div className="whitespace-nowrap border-t border-night-700 px-5 py-3 text-xs text-ink-faint opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100">← → panel · F tam ekran</div>
      </aside>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative flex items-center gap-4 border-b border-night-700 bg-night-900/70 px-6 py-3 backdrop-blur">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm text-ink-faint">{subtitle(panel) ?? 'Sunum'}</div>
            <div className="truncate text-lg font-semibold">{panel.short}</div>
          </div>
          <div className="flex items-center gap-1.5" aria-label="Panel göstergesi">
            {PANELS.map((p, i) => (
              <button key={p.id} type="button" onClick={() => go(i)} aria-label={`${i + 1}. panel: ${p.short}`} title={p.short}
                className={`h-3 rounded-full transition-all ${i === index ? 'w-8 bg-taxi' : 'w-3 bg-night-600 hover:bg-ink-faint'}`} />
            ))}
            <span className="ml-2 text-sm text-ink-faint num">{index + 1} / {PANELS.length}</span>
            {total > 1 && <span className="ml-1 rounded-full bg-night-800 px-2.5 py-0.5 text-sm font-semibold text-taxi-ink num">slayt {slide + 1}/{total}</span>}
          </div>
          <button type="button" onClick={prev} disabled={atStart} className="rounded-lg border border-night-600 px-3 py-1.5 text-sm hover:border-taxi disabled:opacity-30" aria-label="Önceki panel">←</button>
          <button type="button" onClick={next} disabled={atEnd} className="rounded-lg border border-night-600 px-3 py-1.5 text-sm hover:border-taxi disabled:opacity-30" aria-label="Sonraki panel">→</button>
          <button type="button" onClick={toggleTheme} className="rounded-lg border border-night-600 px-3 py-1.5 text-sm hover:border-taxi" aria-label="Tema değiştir" title="Aydınlık / karanlık mod">{theme === 'dark' ? '☀ Aydınlık' : '🌙 Karanlık'}</button>
          <button type="button" onClick={toggleFull} className="rounded-lg bg-taxi px-3 py-1.5 text-sm font-semibold text-on-taxi hover:bg-taxi-deep">{isFull ? 'Tam ekrandan çık' : '⛶ Tam ekran'}</button>
          <div className="absolute inset-x-0 bottom-0 h-1 bg-night-800">
            <div className="h-full bg-gradient-to-r from-taxi to-signal transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
          </div>
        </header>
        <main ref={mainRef} onScroll={onScroll} className="flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div key={`${panel.id}-${slide}`} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.28 }}
              className="mx-auto max-w-[1560px] px-8 py-8">
              {panel.kind === 'intro' && <Intro slide={slide} />}
              {panel.kind === 'student' && <StudentPanel panel={panel} slide={slide} />}
              {panel.kind === 'thanks' && <Thanks />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  )
}

function toggleFull() {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen?.()
}
