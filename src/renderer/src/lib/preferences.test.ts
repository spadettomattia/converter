import { DEFAULT_PREFERENCES, loadPreferences, savePreferences } from './preferences'

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial))
  return {
    get length() {
      return values.size
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => void values.delete(key),
    setItem: (key, value) => void values.set(key, value)
  }
}

describe('preferences', () => {
  it('returns the defaults when nothing was saved', () => {
    expect(loadPreferences(memoryStorage())).toEqual(DEFAULT_PREFERENCES)
  })

  it('reads back what was saved', () => {
    const storage = memoryStorage()
    const saved = {
      format: 'docx',
      includeAttachments: false,
      defaultTemplateId: '11111111-1111-4111-8111-111111111111',
      fillEmailWidth: 480,
      theme: 'dark'
    } as const

    savePreferences(saved, storage)

    expect(loadPreferences(storage)).toEqual(saved)
  })

  it.each(['not json', '{"format":"exe"}', '[]', 'null'])(
    'falls back to the defaults for the stored value %j',
    (value) => {
      expect(loadPreferences(memoryStorage({ 'converti.preferences': value }))).toEqual(
        DEFAULT_PREFERENCES
      )
    }
  )

  it('drops a stored email width that is not a sensible number of pixels', () => {
    const stored = JSON.stringify({ ...DEFAULT_PREFERENCES, fillEmailWidth: -50 })

    expect(
      loadPreferences(memoryStorage({ 'converti.preferences': stored })).fillEmailWidth
    ).toBeNull()
  })

  it('falls back to the system theme when the stored theme is unknown', () => {
    const stored = JSON.stringify({ ...DEFAULT_PREFERENCES, theme: 'purple' })

    expect(loadPreferences(memoryStorage({ 'converti.preferences': stored })).theme).toBe('system')
  })

  it('drops a default template id that is not a template id', () => {
    const storage = memoryStorage({
      'converti.preferences': '{"format":"doc","defaultTemplateId":"../x"}'
    })

    expect(loadPreferences(storage)).toEqual({ ...DEFAULT_PREFERENCES, format: 'doc' })
  })

  it('keeps valid fields and fills the missing ones', () => {
    const storage = memoryStorage({ 'converti.preferences': '{"format":"doc"}' })

    expect(loadPreferences(storage)).toEqual({ ...DEFAULT_PREFERENCES, format: 'doc' })
  })

  it('ignores the removed askBeforeUpload key in stored preferences', () => {
    const storage = memoryStorage({
      'converti.preferences': '{"format":"doc","includeAttachments":false,"askBeforeUpload":false}'
    })

    expect(loadPreferences(storage)).toEqual({
      format: 'doc',
      includeAttachments: false,
      defaultTemplateId: null,
      fillEmailWidth: null,
      theme: 'system'
    })
  })

  it('works without storage', () => {
    expect(loadPreferences(undefined)).toEqual(DEFAULT_PREFERENCES)
    expect(() => savePreferences(DEFAULT_PREFERENCES, undefined)).not.toThrow()
  })

  it('ignores a storage that refuses to write', () => {
    const storage = memoryStorage()
    storage.setItem = () => {
      throw new Error('full')
    }

    expect(() => savePreferences(DEFAULT_PREFERENCES, storage)).not.toThrow()
  })
})
