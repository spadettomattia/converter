const LATEST_RELEASE_API = 'https://api.github.com/repos/spadettomattia/converter/releases/latest'
const DOWNLOAD_PREFIX = 'https://github.com/spadettomattia/converter/releases/download/'
const INSTALLER_PATTERNS = {
  win: /^Converti-Setup-[\d.]+\.exe$/,
  mac: /^Converti-[\d.]+-mac-arm64\.dmg$/,
  macIntel: /^Converti-[\d.]+-mac-x64\.dmg$/
}
const PLATFORMS_LABEL = 'Windows 10 e 11 · macOS 12 o successivo'

function platformOf(button) {
  const platform = button.dataset.download
  if (platform === 'mac' || platform === 'win') {
    return platform
  }
  return document.documentElement.dataset.os === 'mac' ? 'mac' : 'win'
}

function findInstaller(assets, pattern) {
  return assets.find(
    (asset) => pattern.test(asset.name) && asset.browser_download_url?.startsWith(DOWNLOAD_PREFIX)
  )
}

async function pointToLatestInstallers() {
  const buttons = document.querySelectorAll('[data-download]')
  const release = document.querySelector('[data-release]')
  if (buttons.length === 0) {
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
    const assets = Array.isArray(data.assets) ? data.assets : []
    const urls = {
      win: findInstaller(assets, INSTALLER_PATTERNS.win)?.browser_download_url,
      mac: findInstaller(assets, INSTALLER_PATTERNS.mac)?.browser_download_url,
      macIntel: findInstaller(assets, INSTALLER_PATTERNS.macIntel)?.browser_download_url
    }
    document.querySelectorAll('[data-download-mac-intel]').forEach((link) => {
      if (urls.macIntel) {
        link.href = urls.macIntel
      }
    })
    buttons.forEach((button) => {
      const platform = platformOf(button)
      const url = urls[platform]
      button.toggleAttribute('data-soon', platform === 'mac' && !url)
      if (url) {
        button.href = url
      }
    })
    const version = String(data.tag_name ?? '').replace(/^v/, '')
    if (release && version) {
      release.textContent = `Versione ${version} · Gratis · ${PLATFORMS_LABEL}`
    }
  } catch {
    if (release) {
      release.textContent = `Gratis · ${PLATFORMS_LABEL}`
    }
  }
}

pointToLatestInstallers()
