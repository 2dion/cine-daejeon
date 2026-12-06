import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'

// Vercel 분석 도구는 Vercel에 배포된 주소에서만 동작한다.
// Cloudflare Workers(cine-daejeon.2dion.com)에서는 불러오지 않는다.
const isVercel = window.location.hostname.endsWith('.vercel.app')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    {isVercel && <Analytics />}
    {isVercel && <SpeedInsights />}
  </StrictMode>,
)
