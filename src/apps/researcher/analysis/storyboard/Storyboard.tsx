import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { AIGeneratedTag } from '@/components/AIGenerated'
import { Button } from '@/components/Button'
import { screenById, studyPath } from '@/routes/screens'
import type { Basis, CodebookDoc } from '@/state/codebook'
import { plural } from '@/state/reportLogic'
import type { ShowreelDoc } from '@/state/showreel'
import { columnsFor, lengthText, storyboardPlan, type SbClip, type SbPlan, type SbTheme, type SbThemeInput } from '@/state/storyboard'
import { mmss } from '../../review/reviewUi'
import './storyboard.css'

const FOOT_LEFT = 'Labels are the researcher’s accepted codes. Quotes are exact words from the interviews.'
const KEY = ['Title = approved theme', 'Bold line = accepted code', 'Italic = exact respondent words']
const KEY_BAND = 'Shaded sentence = AI summary'

/** The screen the storyboard was opened from: Theme videos with that theme selected, or its Showreel tab. */
const backTo = (studyId: string, mode: 'theme' | 'study', themeId: string) => `${studyPath(studyId, screenById.A3V)}?${mode === 'study' ? 'tab=showreel' : `theme=${encodeURIComponent(themeId)}`}`
const momentHref = (studyId: string, c: SbClip, back: string) => `${studyPath(studyId, { ...screenById.R22, path: screenById.R22.path.replace(':sessionId', c.sessionId) })}?from=storyboard&at=${c.at}&back=${encodeURIComponent(back)}`

function Foot({ page, pages, band, noKey }: { page: number; pages: number; band?: boolean; noKey?: boolean }) {
  return (
    <footer className="sb-foot">
      {!noKey && <p className="sb-key" data-testid="sb-key">{[...KEY, ...(band ? [KEY_BAND] : [])].join(' · ')}</p>}
      <div className="sb-foot-row">
        <span>{FOOT_LEFT}</span>
        <span data-testid="sb-pageno">Page {page} of {pages}</span>
      </div>
    </footer>
  )
}

function ThemePage({ plan, theme, studyId, page }: { plan: SbPlan; theme: SbTheme; studyId: string; page: number }) {
  const cols = columnsFor(theme.clips.length)
  const rows = Math.max(1, Math.ceil(theme.clips.length / cols))
  return (
    <section className="sb-page" data-testid="sb-page" data-theme={theme.id} aria-label={`Storyboard: ${theme.name}`}>
      <header className="sb-head">
        <div className="sb-head-main">
          <div className="sb-kicker">PulseAI Qual · Storyboard</div>
          <h2 className="sb-title" data-testid="sb-title">{theme.name}</h2>
          <p className="sb-meta" data-testid="sb-meta">{plan.studyName} · {plan.client} · {theme.n} of {theme.of} people · {plural(theme.clips.length, 'clip')} · {lengthText(theme.seconds)}</p>
        </div>
        <span className="sb-pill">Theme video</span>
      </header>
      {theme.summary && (
        <p className="sb-band" data-testid="sb-band">
          <AIGeneratedTag className="sb-ai" />
          <span>{theme.summary}</span>
        </p>
      )}
      <ol className="sb-grid" style={{ ['--sb-cols' as string]: cols, ['--cards' as string]: theme.clips.length }} data-cols={cols} data-rows={rows} data-testid="sb-grid" aria-label="Clips in order">
        {theme.clips.map((c, i) => (
          <li key={c.id} className="sb-cell">
            <Link to={momentHref(studyId, c, backTo(studyId, plan.mode, theme.id))} className="sb-card" style={{ ['--i' as string]: i }} data-testid="sb-card" data-clip={c.id} aria-label={`Open ${c.participantId} at ${mmss(c.at)} in the transcript`}>
              <div className="sb-framewrap">
                <div className="sb-frame" aria-hidden="true">
                  <span className="sb-badge" data-testid="sb-badge">{c.n}</span>
                  <span className="sb-play" />
                </div>
                {i % cols !== cols - 1 && i < theme.clips.length - 1 && <span className="sb-arrow" style={{ ['--i' as string]: i }} aria-hidden="true" data-testid="sb-arrow" />}
              </div>
              <p className="sb-label" data-testid="sb-label">{c.label}</p>
              <blockquote className="sb-quote" data-testid="sb-quote">“{c.quote}”</blockquote>
              <p className="sb-by" data-testid="sb-by">{c.participantId} · {c.segment} · {mmss(c.at)} · {c.seconds} s</p>
            </Link>
          </li>
        ))}
      </ol>
      <Foot page={page} pages={plan.pages} band={!!theme.summary} />
    </section>
  )
}

function CoverPage({ plan }: { plan: SbPlan }) {
  const date = new Date(`${plan.date}T12:00:00`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  return (
    <section className="sb-page" data-testid="sb-cover" aria-label="Storyboard cover">
      <div className="sb-cover-body sb-cover">
        <div className="sb-kicker">PulseAI Qual · Storyboard</div>
        <h1 data-testid="sb-cover-title">{plan.studyName}</h1>
        <p className="sb-meta">{plan.client} · {date} · {plural(plan.themes.length, 'theme')}</p>
        <ol className="sb-list" data-testid="sb-cover-list">
          {plan.themes.map((t, i) => (
            <li key={t.id}>
              <span className="sb-n">{i + 1}</span>
              <span className="sb-grow">{t.name}</span>
              <span className="sb-n">{t.n} of {t.of} people · {plural(t.clips.length, 'clip')} · {lengthText(t.seconds)}</span>
            </li>
          ))}
        </ol>
      </div>
      <Foot page={1} pages={plan.pages} noKey />
    </section>
  )
}

function NotesPage({ plan, page }: { plan: SbPlan; page: number }) {
  return (
    <section className="sb-page" data-testid="sb-notes" aria-label="Storyboard closing note">
      <header className="sb-head">
        <div className="sb-head-main">
          <div className="sb-kicker">PulseAI Qual · Storyboard</div>
          <h2 className="sb-title">Closing note</h2>
        </div>
      </header>
      <ul className="sb-notes">
        {plan.notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <Foot page={page} pages={plan.pages} />
    </section>
  )
}

/** A full-screen preview of the page (or pages), and the way to print it. CSS-only motion. */
export function StoryboardPreview(p: { mode: 'theme' | 'study'; themeId?: string; studyId: string; studyName: string; client: string; doc: CodebookDoc; basis: Basis; show: ShowreelDoc; themes: SbThemeInput[]; onClose: () => void }) {
  const { mode, themeId, studyId, doc, basis, show, themes, studyName, client, onClose } = p
  const plan = useMemo(() => storyboardPlan({ mode, themeId, doc, basis, show, themes, studyName, client }), [mode, themeId, doc, basis, show, themes, studyName, client])
  const [scale, setScale] = useState(1)
  const scroller = useRef<HTMLDivElement>(null)
  const sheets = useRef<Record<string, HTMLDivElement | null>>({})

  // The file name Chrome suggests for the PDF is the page title.
  useLayoutEffect(() => {
    const before = document.title
    const what = mode === 'study' ? 'full study' : (plan.themes[0]?.name ?? 'theme')
    document.title = `${studyName} - storyboard - ${what} - ${plan.date}`
    document.body.classList.add('sb-open')
    return () => {
      document.title = before
      document.body.classList.remove('sb-open')
    }
  }, [mode, plan.themes, plan.date, studyName])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // Fit the A4 sheet (297 mm = 1122.5 px) to the window.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const fit = () => setScale(Math.min(1.25, Math.max(0.3, Math.min((el.clientWidth - 48) / 1122.5, (el.clientHeight - 32) / 793.7))))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  let page = 0
  const jump = (key: string) => sheets.current[key]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const sheet = (key: string, node: React.ReactNode) => (
    <div key={key} ref={(el) => { sheets.current[key] = el }} className="sb-sheet" style={{ zoom: scale }}>
      {node}
    </div>
  )

  return createPortal(
    <div className="sb-root" role="dialog" aria-modal="true" aria-label="Storyboard preview" data-testid="storyboard-preview">
      <div className="sb-toolbar">
        <h2 className="text-base font-semibold">Storyboard</h2>
        {mode === 'study' && (
          <nav className="flex flex-wrap items-center gap-1" aria-label="Pages" data-testid="sb-switcher">
            {plan.cover && <button type="button" className="rounded-xs px-2 py-1 text-sm text-graphite hover:bg-haze" onClick={() => jump('cover')}>Cover</button>}
            {plan.themes.map((t) => (
              <button key={t.id} type="button" className="rounded-xs px-2 py-1 text-sm text-graphite hover:bg-haze" data-testid="sb-switch" onClick={() => jump(t.id)}>{t.name}</button>
            ))}
          </nav>
        )}
        <span className="flex-1" />
        <Button variant="primary" onClick={() => window.print()} data-testid="sb-download">Download PDF</Button>
        <Button onClick={onClose} data-testid="sb-close">Close</Button>
      </div>
      <div className="sb-scroll" ref={scroller}>
        <div className="sb-stack">
          {plan.cover && sheet('cover', <CoverPage plan={plan} />)}
          {plan.themes.map((t) => {
            page += 1 + (plan.cover && page === 0 ? 1 : 0)
            return <Fragment key={t.id}>{sheet(t.id, <ThemePage plan={plan} theme={t} studyId={studyId} page={page} />)}</Fragment>
          })}
          {plan.notes.length > 0 && sheet('notes', <NotesPage plan={plan} page={plan.pages} />)}
        </div>
      </div>
    </div>,
    document.body,
  )
}
