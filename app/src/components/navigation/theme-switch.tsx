'use client'

import { useEffect, useLayoutEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { usePathname } from '@/i18n/navigation'
import { isThemed, preferredTheme, type Theme } from '@/lib/theme'

/** Switches between light and dark. Not there on pages without a dark version. */
export function ThemeSwitch() {
  const t = useTranslations('nav')
  const themed = isThemed(usePathname())
  // Unknown until mounted: the server can't tell. The script in <head> has set the class by then.
  const [theme, setTheme] = useState<Theme | null>(null)

  useEffect(() => {
    const update = () => setTheme(preferredTheme())
    update()
    const device = matchMedia('(prefers-color-scheme: dark)')
    device.addEventListener('change', update)
    return () => device.removeEventListener('change', update)
  }, [])

  useLayoutEffect(() => {
    if (theme) document.documentElement.classList.toggle('dark', themed && theme === 'dark')
  }, [themed, theme])

  if (!themed) return null

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    localStorage.setItem('theme', next)
    setTheme(next)
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={t('switchTheme')}
      title={t('switchTheme')}
      className="p-2 text-muted-foreground hover:text-foreground hover:bg-accent rounded-md transition-colors"
    >
      <Moon className="w-4 h-4 dark:hidden" />
      <Sun className="hidden w-4 h-4 dark:block" />
    </button>
  )
}
