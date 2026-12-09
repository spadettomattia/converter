const LATEST_RELEASE_API = 'https://api.github.com/repos/spadettomattia/converter/releases/latest'
const DOWNLOAD_PREFIX = 'https://github.com/spadettomattia/converter/releases/download/'
const INSTALLER_PATTERN = /^Converti-Setup-[\d.]+\.exe$/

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
    const installer = (data.assets ?? []).find(
      (asset) =>
        INSTALLER_PATTERN.test(asset.name) && asset.browser_download_url?.startsWith(DOWNLOAD_PREFIX)
    )
    if (!installer) {
      return
    }
    button.href = installer.browser_download_url
    const version = String(data.tag_name ?? '').replace(/^v/, '')
    release.textContent = `Versione ${version} · Gratis · Windows 10 e 11`
  } catch {
    release.textContent = 'Gratis · Windows 10 e 11'
  }
}

pointToLatestInstaller()
