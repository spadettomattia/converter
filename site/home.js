const FRONT_HOLD_MS = 2400
const BACK_HOLD_MS = 3200
const START_DELAY_MS = 1200
const REVEAL_MARGIN = '0px 0px -10% 0px'
const STEP_MARGIN = '-45% 0px -45% 0px'
const STAGE_TILT_DEG = 4
const TILE_TILT_DEG = 4
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')

function revealOnScroll() {
  const targets = document.querySelectorAll('.reveal')
  if (!('IntersectionObserver' in window)) {
    targets.forEach((el) => el.classList.add('is-in'))
    return
  }
  const observer = new IntersectionObserver(
    (entries) => {
      entries
        .filter((entry) => entry.isIntersecting)
        .forEach((entry) => {
          entry.target.classList.add('is-in')
          observer.unobserve(entry.target)
        })
    },
    { rootMargin: REVEAL_MARGIN }
  )
  targets.forEach((el) => observer.observe(el))
}

function followStorySteps() {
  const device = document.querySelector('[data-device]')
  const steps = document.querySelectorAll('.story-step')
  if (!device || steps.length === 0 || !('IntersectionObserver' in window)) {
    return
  }
  const activate = (step) => {
    steps.forEach((el) => el.classList.toggle('is-active', el === step))
    device.dataset.active = step.dataset.step
  }
  activate(steps[0])
  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries.find((entry) => entry.isIntersecting)
      if (visible) {
        activate(visible.target)
      }
    },
    { rootMargin: STEP_MARGIN }
  )
  steps.forEach((el) => observer.observe(el))
}

function showWord(words, index) {
  words.forEach((word, position) => {
    const wasOn = word.classList.contains('is-on')
    word.classList.toggle('is-on', position === index)
    word.classList.toggle('is-off', wasOn && position !== index)
  })
}

function announcePair(pair, phase) {
  document.dispatchEvent(new CustomEvent('converti:pair', { detail: { pair, phase } }))
}

function convertInLoop() {
  const fromWords = [...document.querySelectorAll('.pill.from .pill-word')]
  const toWords = [...document.querySelectorAll('.pill.to .pill-word')]
  if (fromWords.length === 0 || fromWords.length !== toWords.length) {
    return
  }
  let pair = 0
  const paused = () => reducedMotion.matches || document.hidden
  const showFront = () => {
    if (!paused()) {
      pair = (pair + 1) % fromWords.length
      showWord(fromWords, pair)
      announcePair(pair, 'front')
    }
    setTimeout(showBack, FRONT_HOLD_MS)
  }
  const showBack = () => {
    if (!paused()) {
      showWord(toWords, pair)
      announcePair(pair, 'back')
    }
    setTimeout(showFront, BACK_HOLD_MS)
  }
  setTimeout(() => {
    if (!paused()) {
      announcePair(pair, 'front')
    }
    setTimeout(showBack, FRONT_HOLD_MS)
  }, START_DELAY_MS)
}

function tintAppbarOnScroll() {
  const appbar = document.querySelector('[data-appbar]')
  const hero = document.querySelector('.hero')
  if (!appbar || !hero || !('IntersectionObserver' in window)) {
    return
  }
  const observer = new IntersectionObserver(
    ([entry]) => {
      appbar.toggleAttribute('data-scrolled', !entry.isIntersecting)
    },
    { rootMargin: '-88px 0px 0px 0px' }
  )
  observer.observe(hero)
}

function trackPointer(element, onMove, onLeave) {
  let frame = 0
  let last = null
  element.addEventListener('pointermove', (event) => {
    last = event
    if (frame) {
      return
    }
    frame = requestAnimationFrame(() => {
      frame = 0
      const box = element.getBoundingClientRect()
      onMove((last.clientX - box.left) / box.width, (last.clientY - box.top) / box.height, box)
    })
  })
  element.addEventListener('pointerleave', () => {
    cancelAnimationFrame(frame)
    frame = 0
    onLeave()
  })
}

function tiltWithPointer() {
  if (!finePointer.matches || reducedMotion.matches) {
    return
  }
  const hero = document.querySelector('.hero')
  const stage = document.querySelector('[data-stage]')
  if (hero && stage) {
    trackPointer(
      hero,
      (x, y, box) => {
        hero.classList.add('is-tracking')
        hero.style.setProperty('--mx', `${x * box.width}px`)
        hero.style.setProperty('--my', `${y * box.height}px`)
        stage.style.setProperty('--tx', `${(x - 0.5) * 2 * STAGE_TILT_DEG}deg`)
        stage.style.setProperty('--ty', `${(0.5 - y) * 2 * STAGE_TILT_DEG}deg`)
        stage.style.setProperty('--dx', String(x - 0.5))
        stage.style.setProperty('--dy', String(y - 0.5))
      },
      () => {
        hero.classList.remove('is-tracking')
        stage.style.removeProperty('--tx')
        stage.style.removeProperty('--ty')
        stage.style.removeProperty('--dx')
        stage.style.removeProperty('--dy')
      }
    )
  }
  document.querySelectorAll('.tile').forEach((tile) => {
    trackPointer(
      tile,
      (x, y) => {
        tile.style.setProperty('--px', `${x * 100}%`)
        tile.style.setProperty('--py', `${y * 100}%`)
        tile.style.setProperty('--rx', `${(x - 0.5) * 2 * TILE_TILT_DEG}deg`)
        tile.style.setProperty('--ry', `${(0.5 - y) * 2 * TILE_TILT_DEG}deg`)
      },
      () => {
        tile.style.removeProperty('--rx')
        tile.style.removeProperty('--ry')
      }
    )
  })
}

function switchInstallPlatform() {
  const section = document.querySelector('[data-install]')
  const buttons = [...document.querySelectorAll('[data-platform]')]
  if (!section || buttons.length === 0) {
    return
  }
  const select = (platform) => {
    section.dataset.show = platform
    buttons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.platform === platform))
    })
  }
  buttons.forEach((button) => {
    button.addEventListener('click', () => select(button.dataset.platform))
  })
  select(document.documentElement.dataset.os === 'mac' ? 'mac' : 'win')
}

function openLinkedAnswer() {
  const open = (hash) => {
    const answer = hash.length > 1 ? document.getElementById(hash.slice(1)) : null
    if (answer instanceof HTMLDetailsElement) {
      answer.open = true
    }
  }
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', () => open(link.hash))
  })
  open(window.location.hash)
}

revealOnScroll()
followStorySteps()
convertInLoop()
tintAppbarOnScroll()
tiltWithPointer()
switchInstallPlatform()
openLinkedAnswer()
