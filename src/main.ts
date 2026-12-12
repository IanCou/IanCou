import './style.css'
import { initMetrics } from './metrics.ts'
import { initTurntable } from './turntable.ts'

const EMAIL = 'iancoutinho40@gmail.com'

function initReveal() {
  const els = document.querySelectorAll<HTMLElement>('.reveal')
  if (!('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('on'))
    return
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('on')
        io.unobserve(entry.target)
      }
    },
    { threshold: 0.12 },
  )
  els.forEach((el) => io.observe(el))
}

function initCopyEmail() {
  const button = document.getElementById('mail')
  const note = document.getElementById('mail-note')
  if (!button || !note) return
  let timer: number | undefined
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(EMAIL)
      note.textContent = 'copied'
    } catch {
      note.textContent = 'select and copy the address'
    }
    window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      note.textContent = 'click to copy'
    }, 1600)
  })
}

initReveal()
initCopyEmail()
initTurntable()
initMetrics()
