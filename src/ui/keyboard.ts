/**
 * iPhones slide the whole page up when the keyboard opens, which pushes the top bar off the screen.
 * This makes the app exactly as tall as the space above the keyboard instead, and scrolls the field into view.
 */
export function fitKeyboard() {
  const vv = window.visualViewport
  if (!vv) return
  const root = document.documentElement
  const app = document.getElementById('app')!
  const fit = () => {
    const kb = root.clientHeight - vv.height
    const open = kb > 120 && vv.scale < 1.05
    root.classList.toggle('kb', open)
    root.style.setProperty('--kb', open ? `${kb}px` : '0px')
    app.style.height = open ? `${vv.height}px` : ''
    app.style.top = open ? `${vv.offsetTop}px` : ''
    if (open) reveal()
  }
  vv.addEventListener('resize', () => { scrollTo(0, 0); fit() })
  vv.addEventListener('scroll', fit)
  // The step buttons appear just after the focus, so wait a frame.
  document.addEventListener('focusin', () => requestAnimationFrame(() => { if (root.classList.contains('kb')) reveal() }))
}

/** Keeps the focused field, its step buttons and the rest timer all visible. */
function reveal() {
  const el = document.activeElement as HTMLElement | null
  const page = el?.closest<HTMLElement>('.page')
  if (!el || !page || !el.matches('input, textarea')) return
  const row = el.closest('.set') ?? el
  const next = row.nextElementSibling
  const top = row.getBoundingClientRect().top
  const bottom = (next?.classList.contains('nudge') ? next : row).getBoundingClientRect().bottom
  const area = page.getBoundingClientRect()
  const from = page.querySelector('.nav')?.getBoundingClientRect().bottom ?? area.top
  const to = document.querySelector('.rest')?.getBoundingClientRect().top ?? area.bottom
  if (bottom > to - 10) page.scrollTop += bottom - to + 10
  else if (top < from + 10) page.scrollTop -= from + 10 - top
}
