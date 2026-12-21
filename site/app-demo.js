const MAILS = [
  { subject: 'Verbale della riunione', from: 'Ufficio tecnico · 08:40', folder: 'Preventivi 2027' },
  { subject: 'Preventivo 2027', from: 'Studio Rossi · 09:58 · 2 allegati', folder: 'Preventivi 2027' },
  { subject: 'Ordine fornitore n. 418', from: 'Logistica Ferri · 10:24 · 1 allegato', folder: 'Ordini 2026' }
]
const FOLDERS = {
  Clienti: ['Contratto Bianchi.pdf', 'Anagrafica clienti.docx'],
  'Preventivi 2027': ['Preventivo 2027.pdf', 'Preventivo 2027.docx'],
  'Ordini 2026': ['Ordine fornitore n. 418.pdf', 'Fattura n. 418.pdf']
}
const SAVES = {
  pdf: { log: 'Salvata come PDF', toast: 'Salvata come PDF sul computer', icon: '#i-doc' },
  word: { log: 'Salvata come Word', toast: 'Salvata come Word sul computer', icon: '#i-pen' },
  drive: { log: 'Email messa su Drive', toast: 'Email messa su Drive', icon: '#i-cloud' },
  form: { log: 'Modulo compilato su Drive', toast: 'Modulo compilato su Drive', icon: '#i-form' }
}
const FORM_DATE = '18/12/2026'
const FORM_NUMBER = '12'
const MAX_LOG_ROWS = 4
const TOAST_MS = 2200
const CURSOR_MOVE_MS = 520
const CURSOR_PRESS_MS = 180
const SVG_NS = 'http://www.w3.org/2000/svg'

function iconElement(href) {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('class', 'ico')
  const use = document.createElementNS(SVG_NS, 'use')
  use.setAttribute('href', href)
  svg.append(use)
  return svg
}

function rowText(title, detail) {
  const text = document.createElement('span')
  text.className = 'app-text'
  const strong = document.createElement('b')
  strong.textContent = title
  const small = document.createElement('small')
  small.textContent = detail
  text.append(strong, small)
  return text
}

function iconBox(href, tone) {
  const box = document.createElement('span')
  box.className = tone ? `app-ico ${tone}` : 'app-ico'
  box.append(iconElement(href))
  return box
}

function currentTime() {
  return new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
}

function createDemo(app) {
  const panes = (screen) => [...app.querySelectorAll(`[data-for="${screen}"] .app-pane`)]
  const toast = app.querySelector('[data-toast]')
  const cursor = app.querySelector('[data-cursor]')
  const state = { mail: 0, folder: 'Preventivi 2027', toastTimer: 0 }

  const showPane = (screen, name) => {
    panes(screen).forEach((pane, index) => {
      const isTarget = name ? pane.dataset.pane === name : index === 0
      pane.classList.toggle('is-on', isTarget)
    })
  }

  const go = (screen) => {
    app.dataset.screen = screen
    app.querySelectorAll('[data-go]').forEach((button) => {
      button.setAttribute('aria-current', String(button.dataset.go === screen))
    })
  }

  const openMail = (index) => {
    const mail = MAILS[index] ?? MAILS[0]
    state.mail = MAILS.indexOf(mail)
    app.querySelector('[data-mail-subject]').textContent = mail.subject
    app.querySelector('[data-mail-from]').textContent = mail.from
    go('email')
    showPane('email', 'message')
  }

  const openFolder = (name) => {
    const files = FOLDERS[name] ?? []
    state.folder = name
    app.querySelector('[data-folder-name]').textContent = name
    const list = app.querySelector('[data-files]')
    list.replaceChildren(
      ...files.map((file) => {
        const row = document.createElement('div')
        row.className = 'app-row app-file'
        const isPdf = file.endsWith('.pdf')
        row.append(iconBox(isPdf ? '#i-doc' : '#i-pen', isPdf ? 'tert' : ''), rowText(file, isPdf ? 'PDF' : 'Word'))
        if (isPdf) {
          const fill = document.createElement('button')
          fill.type = 'button'
          fill.className = 'app-chip small'
          fill.dataset.openForm = file.replace(/\.pdf$/, '')
          fill.textContent = 'Compila modulo'
          row.append(fill)
        }
        return row
      })
    )
    go('drive')
    showPane('drive', 'folder')
  }

  const typeInto = (field, value) => {
    const target = app.querySelector(`[data-field="${field}"]`)
    target.textContent = value
    target.style.setProperty('--n', String(Math.max(value.length, 1)))
    target.classList.remove('is-typing')
    void target.offsetWidth
    target.classList.toggle('is-typing', value.length > 0)
  }

  const openForm = (source) => {
    app.querySelector('[data-form-source]').textContent = source
      ? `Da ${source}.pdf`
      : 'Senza documento: scrivi tu i campi'
    go('forms')
    showPane('forms', 'form')
    typeInto('date', FORM_DATE)
    typeInto('subject', source)
    typeInto('number', source ? FORM_NUMBER : '')
  }

  const showToast = (message) => {
    toast.querySelector('span').textContent = message
    toast.classList.add('is-on')
    clearTimeout(state.toastTimer)
    state.toastTimer = setTimeout(() => toast.classList.remove('is-on'), TOAST_MS)
  }

  const logAction = (kind) => {
    const save = SAVES[kind]
    const log = app.querySelector('[data-log]')
    const row = document.createElement('button')
    row.type = 'button'
    row.className = 'app-row is-new'
    const mail = MAILS[state.mail]
    if (kind === 'drive') {
      row.dataset.openFolder = mail.folder
    } else if (kind === 'form') {
      row.dataset.openForm = 'Preventivo 2027'
    } else {
      row.dataset.openMail = String(state.mail)
    }
    const detail = kind === 'form' ? 'Ordine di Servizio n. 12' : mail.subject
    row.append(iconBox(save.icon, kind === 'form' ? 'tert' : ''), rowText(save.log, `${detail} · ${currentTime()}`))
    log.prepend(row)
    ;[...log.children].slice(MAX_LOG_ROWS).forEach((extra) => extra.remove())
  }

  const save = (kind) => {
    if (!SAVES[kind]) {
      return
    }
    logAction(kind)
    showToast(SAVES[kind].toast)
  }

  const handlers = [
    ['[data-go]', (el) => (go(el.dataset.go), showPane(el.dataset.go))],
    ['[data-open-mail]', (el) => openMail(Number(el.dataset.openMail))],
    ['[data-open-folder]', (el) => openFolder(el.dataset.openFolder)],
    ['[data-open-form]', (el) => openForm(el.dataset.openForm)],
    ['[data-back]', (el) => showPane(el.closest('[data-for]').dataset.for)],
    ['[data-save]', (el) => save(el.dataset.save)]
  ]

  app.addEventListener('click', (event) => {
    for (const [selector, handle] of handlers) {
      const target = event.target.closest(selector)
      if (target && app.contains(target)) {
        handle(target)
        return
      }
    }
  })

  const press = (selector) =>
    new Promise((resolve) => {
      const target = app.querySelector(selector)
      if (!target) {
        resolve()
        return
      }
      const box = app.getBoundingClientRect()
      const spot = target.getBoundingClientRect()
      cursor.style.translate = `${spot.left - box.left + spot.width / 2}px ${spot.top - box.top + spot.height / 2}px`
      cursor.classList.add('is-on')
      setTimeout(() => {
        cursor.classList.add('is-pressing')
        target.click()
        setTimeout(() => {
          cursor.classList.remove('is-pressing')
          resolve()
        }, CURSOR_PRESS_MS)
      }, CURSOR_MOVE_MS)
    })

  go('home')
  return { press, hideCursor: () => cursor.classList.remove('is-on') }
}

const TOUR = [
  {
    front: ['[data-go="email"]', '[data-for="email"] [data-open-mail="0"]'],
    back: ['[data-save="pdf"]']
  },
  {
    front: ['[data-for="email"] [data-back]', '[data-for="email"] [data-open-mail="1"]'],
    back: ['[data-save="word"]']
  },
  {
    front: ['[data-for="email"] [data-back]', '[data-for="email"] [data-open-mail="2"]'],
    back: ['[data-save="drive"]']
  },
  {
    front: ['[data-go="drive"]', '[data-for="drive"] [data-open-folder="Preventivi 2027"]'],
    back: ['[data-files] [data-open-form="Preventivo 2027"]']
  }
]

function startAppDemo() {
  const app = document.querySelector('[data-app]')
  if (!app) {
    return
  }
  const demo = createDemo(app)
  const hint = app.querySelector('[data-app-hint]')
  let manual = false
  let visible = true
  let running = Promise.resolve()

  const takeOver = () => {
    if (manual) {
      return
    }
    manual = true
    app.classList.add('is-manual')
    hint.textContent = 'Stai esplorando'
    demo.hideCursor()
  }
  app.addEventListener('pointerdown', takeOver)
  app.addEventListener('keydown', takeOver)

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    }).observe(app)
  }

  document.addEventListener('converti:pair', (event) => {
    const { pair, phase } = event.detail
    const steps = TOUR[pair]?.[phase]
    if (manual || !visible || !steps) {
      return
    }
    running = running.then(() =>
      steps.reduce((chain, selector) => chain.then(() => (manual ? undefined : demo.press(selector))), Promise.resolve())
    )
  })
}

startAppDemo()
