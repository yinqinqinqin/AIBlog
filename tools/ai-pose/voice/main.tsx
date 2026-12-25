import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ThemeProvider } from '@/components/theme/ThemeProvider'
import { VoiceWorkbench } from './VoiceWorkbench'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider><VoiceWorkbench /></ThemeProvider>
  </StrictMode>,
)
