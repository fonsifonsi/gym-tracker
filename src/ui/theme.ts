import { useEffect, useState } from 'preact/hooks'

/** Follows the theme, also when the phone switches on its own. */
export function useDark() {
  const [dark, set] = useState(document.documentElement.dataset.theme === 'dark')
  useEffect(() => {
    const o = new MutationObserver(() => set(document.documentElement.dataset.theme === 'dark'))
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => o.disconnect()
  }, [])
  return dark
}
