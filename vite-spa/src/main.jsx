import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import './style.css'

// Change this between deploys to check a rollback brings the old version back.
const VERSION = 'v1'

function Home() {
  return <p>Home page. Built by Vite, served as static files.</p>
}

function About() {
  return <p>About page. Open /about directly or refresh here: the site should still load (SPA fallback).</p>
}

function Deep() {
  return <p>A deeper route, /docs/getting-started, also served by index.html.</p>
}

function NotFound() {
  const { pathname } = useLocation()
  return <p>The app's own not-found page for {pathname}.</p>
}

function App() {
  return (
    <main>
      <h1>Vite SPA test <span className="version">{VERSION}</span></h1>
      <nav>
        <Link to="/">Home</Link> <Link to="/about">About</Link> <Link to="/docs/getting-started">Docs</Link>
      </nav>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/docs/getting-started" element={<Deep />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </main>
  )
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
)
