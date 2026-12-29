import React from 'react'
import { createRoot } from 'react-dom/client'
import '@xterm/xterm/css/xterm.css'
import './styles.css'
import './sheets.css'
import './theme.css'
import './popouts.css'
import './updates.css'
import './table.css'
import './handFonts.css'
import './paper.css'
import './safety.css'
import './layout.css'
import './diceWorkshop.css'
import { MainWindow } from './Safety'
import { PopoutApp } from './PopoutApp'
import { startPrefs } from './prefs'
// Last, after every part's own stylesheet.
import './themes.css'
import { popoutOf } from './popoutsClient'

// A tab popped out into a window of its own shows just that tab; the main window shows the whole table.
const popout = popoutOf(window.location.search)
startPrefs()

createRoot(document.getElementById('root')!).render(<React.StrictMode>{popout ? <PopoutApp view={popout} /> : <MainWindow />}</React.StrictMode>)
