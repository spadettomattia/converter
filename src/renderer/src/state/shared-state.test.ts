import {
  driveFillKey,
  forgetFill,
  initialSharedState,
  sharedReducer,
  type SharedAction,
  type SharedState
} from './shared-state'

function start(state: SharedState, templateId: string, values = {}): SharedState {
  return sharedReducer(state, { type: 'fill-started', key: 'b', templateId, values })
}

function reduceUntouched(action: SharedAction, state: SharedState): SharedState {
  const snapshot = structuredClone(state)
  const next = sharedReducer(state, action)
  expect(state).toEqual(snapshot)
  return next
}

describe('sharedReducer', () => {
  it('starts with pdf, the attachments list and no forms', () => {
    expect(initialSharedState).toEqual({
      preferences: {
        format: 'pdf',
        includeAttachments: true,
        defaultTemplateId: null,
        fillEmailWidth: null,
        theme: 'system'
      },
      fills: {}
    })
  })

  it('keeps the form values of each document and starts over with another template', () => {
    const started = start(initialSharedState, 'ods', { capo: 'Rossi' })
    const changed = sharedReducer(started, {
      type: 'fill-value-changed',
      key: 'b',
      fieldId: 'auto',
      value: true
    })
    const other = start(changed, 'verbale')

    expect(changed.fills).toEqual({
      b: { templateId: 'ods', edited: true, values: { capo: 'Rossi', auto: true } }
    })
    expect(started.fills.b.values).toEqual({ capo: 'Rossi' })
    expect(other.fills.b).toEqual({
      templateId: 'verbale',
      edited: true,
      values: {},
      others: { ods: { values: { capo: 'Rossi', auto: true } } }
    })
  })

  it('marks a form as edited only when a value really changes', () => {
    const started = start(initialSharedState, 'ods', { capo: 'Rossi' })
    const same = sharedReducer(started, {
      type: 'fill-value-changed',
      key: 'b',
      fieldId: 'capo',
      value: 'Rossi'
    })

    expect(same).toBe(started)
    expect(started.fills.b.edited).toBeUndefined()
  })

  it('keeps the proposed number with the form values', () => {
    const number = { fieldId: 'n', proposed: '7-2026', used: ['6-2026'] }

    const started = sharedReducer(initialSharedState, {
      type: 'fill-started',
      key: 'b',
      templateId: 'ods',
      values: { n: '7-2026' },
      number
    })

    expect(started.fills.b).toEqual({ templateId: 'ods', values: { n: '7-2026' }, number })
  })

  it('gives back the values written for a template when the user switches back to it', () => {
    const written = sharedReducer(start(initialSharedState, 'ods', { del: 'oggi' }), {
      type: 'fill-value-changed',
      key: 'b',
      fieldId: 'capo',
      value: 'Rossi'
    })

    const other = start(written, 'verbale', { luogo: 'Prati' })
    const back = start(other, 'ods', { del: 'domani' })

    expect(other.fills.b).toMatchObject({ templateId: 'verbale', values: { luogo: 'Prati' } })
    expect(back.fills.b).toEqual({
      templateId: 'ods',
      edited: true,
      values: { del: 'oggi', capo: 'Rossi' },
      others: { verbale: { values: { luogo: 'Prati' } } }
    })
  })

  it('keeps a file name chosen for the form and goes back to the proposed one when emptied', () => {
    const started = start(initialSharedState, 'ods')

    const named = sharedReducer(started, { type: 'fill-file-named', key: 'b', fileName: 'ODS' })
    const cleared = sharedReducer(named, { type: 'fill-file-named', key: 'b', fileName: ' ' })

    expect(named.fills.b?.fileName).toBe('ODS')
    expect(cleared.fills.b).toEqual({ templateId: 'ods', values: {} })
  })

  it('ignores a form value or a name for a document without a form', () => {
    expect(
      sharedReducer(initialSharedState, {
        type: 'fill-value-changed',
        key: 'b',
        fieldId: 'x',
        value: 'y'
      })
    ).toBe(initialSharedState)
    expect(
      sharedReducer(initialSharedState, { type: 'fill-file-named', key: 'b', fileName: 'x' })
    ).toBe(initialSharedState)
  })

  it('merges preference changes without touching the previous state', () => {
    const next = reduceUntouched(
      { type: 'preferences-set', preferences: { format: 'docx', includeAttachments: false } },
      initialSharedState
    )

    expect(next.preferences).toEqual({
      format: 'docx',
      includeAttachments: false,
      defaultTemplateId: null,
      fillEmailWidth: null,
      theme: 'system'
    })
  })

  it('forgets the form of a removed email', () => {
    const started = start(initialSharedState, 'ods')

    expect(reduceUntouched({ type: 'file-removed', key: 'b' }, started).fills).toEqual({})
  })
})

describe('forgetFill', () => {
  it('keeps the state when there is no form for the key', () => {
    expect(forgetFill(initialSharedState, driveFillKey('doc-1'))).toBe(initialSharedState)
  })
})
