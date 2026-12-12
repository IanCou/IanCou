// Hyades turntable: 24 pre-rendered frames, scrubbed by page scroll, pointer drag or arrow keys.
// The sharp hero still stays up until the visitor first scrolls or drags; frames load after the
// page itself so they never compete with first paint.

const FRAME_COUNT = 24
const frameUrl = (i: number) => `/images/hyades/turn/f${String(i).padStart(2, '0')}.webp`

export function initTurntable() {
  const stage = document.getElementById('stage')
  const img = document.getElementById('frame') as HTMLImageElement | null
  const scrub = document.getElementById('scrub')
  if (!stage || !img || !scrub) return

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const frames: HTMLImageElement[] = []
  let loaded = 0
  let current = -1
  let offset = 0
  let drag: { x: number; offset: number } | null = null
  let ticking = false

  const preload = () => {
    for (let i = 0; i < FRAME_COUNT; i++) {
      const frame = new Image()
      frame.decoding = 'async'
      frame.onload = () => {
        loaded++
      }
      frame.src = frameUrl(i)
      frames.push(frame)
    }
  }
  if (document.readyState === 'complete') preload()
  else window.addEventListener('load', preload, { once: true })

  const show = (value: number) => {
    const index = Math.max(0, Math.min(FRAME_COUNT - 1, Math.round(value)))
    const frame = frames[index]
    if (index === current || !frame?.complete || !frame.naturalWidth) return
    current = index
    // The hero still is responsive; the frames are a single size, so drop srcset before swapping.
    img.removeAttribute('srcset')
    img.removeAttribute('sizes')
    img.src = frame.src
    scrub.style.width = `${(index / (FRAME_COUNT - 1)) * 100}%`
  }

  // 0 when the stage is just below the viewport, 1 when it has just scrolled out above it.
  const scrollProgress = () => {
    const rect = stage.getBoundingClientRect()
    const t = 1 - (rect.top + rect.height) / (window.innerHeight + rect.height)
    return Math.max(0, Math.min(1, t))
  }

  const update = () => {
    ticking = false
    if (loaded < FRAME_COUNT) return
    const fromScroll = reduceMotion.matches ? 0 : scrollProgress() * (FRAME_COUNT - 1)
    show((((fromScroll + offset) % FRAME_COUNT) + FRAME_COUNT) % FRAME_COUNT)
  }
  const requestUpdate = () => {
    if (ticking) return
    ticking = true
    requestAnimationFrame(update)
  }

  window.addEventListener('scroll', requestUpdate, { passive: true })

  stage.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    drag = { x: event.clientX, offset }
    stage.setPointerCapture(event.pointerId)
  })
  stage.addEventListener('pointermove', (event) => {
    if (!drag) return
    offset = drag.offset + ((event.clientX - drag.x) / stage.clientWidth) * FRAME_COUNT
    requestUpdate()
  })
  const endDrag = () => {
    drag = null
  }
  stage.addEventListener('pointerup', endDrag)
  stage.addEventListener('pointercancel', endDrag)

  stage.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    offset += event.key === 'ArrowLeft' ? -1 : 1
    requestUpdate()
  })
}
