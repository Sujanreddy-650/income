import { useLayoutEffect, useState } from 'react'

const THEME_STORAGE_KEY = 'invoicepilot-theme'

function getStoredTheme() {
  return window.localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark'
}

export default function useTheme() {
  const [theme, setTheme] = useState(getStoredTheme)

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  }, [theme])

  const toggleTheme = () => {
    setTheme((currentTheme) => (currentTheme === 'dark' ? 'light' : 'dark'))
  }

  return { theme, toggleTheme }
}
