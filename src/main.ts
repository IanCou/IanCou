import './style.css'

const EMAIL = 'ianc@terpmail.umd.edu'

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

function copyWithTextarea(text: string): boolean {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  area.remove()
  return ok
}

function initCopyEmail() {
  const button = document.getElementById('mail')
  const note = document.getElementById('mail-note')
  if (!button || !note) return
  let timer: number | undefined
  button.addEventListener('click', async () => {
    let copied = false
    try {
      await navigator.clipboard.writeText(EMAIL)
      copied = true
    } catch {
      copied = copyWithTextarea(EMAIL)
    }
    if (copied) {
      note.textContent = 'copied'
    } else {
      // No clipboard access at all: open the mail app instead.
      note.textContent = 'opening your mail app'
      window.location.href = `mailto:${EMAIL}`
    }
    window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      note.textContent = 'click to copy'
    }, 1600)
  })
}

document.documentElement.dataset.ready = '1'
initReveal()
initCopyEmail()
