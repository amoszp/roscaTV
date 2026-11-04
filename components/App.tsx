'use client'
import { useEffect } from 'react'
import { useStore } from '@/lib/store'
import { useT } from '@/lib/i18n'
import BottomNav from './nav/BottomNav'
import TopBar, { IconButton, SearchIcon } from './nav/TopBar'
import HomeScreen from './home/HomeScreen'
import LibraryScreen from './library/LibraryScreen'
import SearchScreen from './search/SearchScreen'
import SettingsScreen from './settings/SettingsScreen'
import BottomSheet from './sheets/BottomSheet'
import Toast from './ui/Toast'

export default function App() {
  const { tab, setTab, loadLibrary, loadSettings } = useStore()
  const t = useT()
  useEffect(() => { loadLibrary(); loadSettings() }, [loadLibrary, loadSettings])
  const isLibrary = tab === 'movies' || tab === 'series' || tab === 'anime'
  return (
    <div className="flex flex-col w-full overflow-hidden relative" style={{ height:'100%', background:'var(--bg)' }}>
      {!isLibrary && (
        <TopBar title={t.nav[tab]}>
          {tab !== 'search' && (
            <IconButton label={t.nav.search} onClick={() => setTab('search')}><SearchIcon /></IconButton>
          )}
        </TopBar>
      )}
      <main className="flex-1 min-h-0 overflow-hidden">
        {tab === 'home'     && <HomeScreen />}
        {tab === 'series'   && <LibraryScreen type="series" />}
        {tab === 'anime'    && <LibraryScreen type="anime"  />}
        {tab === 'movies'   && <LibraryScreen type="movies" />}
        {tab === 'search'   && <SearchScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </main>
      <BottomNav />
      <BottomSheet />
      <Toast />
    </div>
  )
}
