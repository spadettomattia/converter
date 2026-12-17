const LATEST_RELEASE_API = 'https://api.github.com/repos/spadettomattia/converter/releases/latest'
const DOWNLOAD_PREFIX = 'https://github.com/spadettomattia/converter/releases/download/'
const INSTALLER_PATTERN = /^Converti-Setup-[\d.]+\.exe$/
const MAC_PATTERNS = {
  '[data-download-mac]': /^Converti-[\d.]+-mac-arm64\.dmg$/,
  '[data-download-mac-intel]': /^Converti-[\d.]+-mac-x64\.dmg$/
}

function findAsset(assets, pattern) {
  return assets.find(
    (asset) =>
      pattern.test(asset.name) && asset.browser_download_url?.startsWith(DOWNLOAD_PREFIX)
  )
}

function pointToMacInstallers(assets) {
  for (const [selector, pattern] of Object.entries(MAC_PATTERNS)) {
    const link = document.querySelector(selector)
    const asset = findAsset(assets, pattern)
    if (link && asset) {
      link.href = asset.browser_download_url
    }
  }
}

async function pointToLatestInstaller() {
  const button = document.querySelector('[data-download]')
  const release = document.querySelector('[data-release]')
  if (!button || !release) {
    return
  }
  try {
    const response = await fetch(LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' }
    })
    if (!response.ok) {
      return
    }
    const data = await response.json()
    const assets = data.assets ?? []
    pointToMacInstallers(assets)
    const installer = findAsset(assets, INSTALLER_PATTERN)
    if (!installer) {
      return
    }
    button.href = installer.browser_download_url
    const version = String(data.tag_name ?? '').replace(/^v/, '')
    release.textContent = `Versione ${version} · Gratis · Windows 10 e 11 · macOS 12 o successivo`
  } catch {
    release.textContent = 'Gratis · Windows 10 e 11 · macOS 12 o successivo'
  }
}

function highlightMacDownload() {
  if (!/Macintosh|Mac OS X/.test(navigator.userAgent)) {
    return
  }
  const windows = document.querySelector('[data-download]')
  const mac = document.querySelector('[data-download-mac]')
  if (!windows || !mac) {
    return
  }
  windows.classList.add('tonal')
  mac.classList.remove('tonal')
  windows.before(mac)
}

highlightMacDownload()
pointToLatestInstaller()
