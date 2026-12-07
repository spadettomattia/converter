import { inviteSentence } from './share-invite'

describe('inviteSentence', () => {
  it('describes what people can do in a shared folder', () => {
    expect(inviteSentence(['anna@example.com'], 'Condominio', 'writer', true)).toBe(
      'anna@example.com troverà «Condominio» in Condivisi con me sul suo Drive e potrà aggiungere, modificare e cancellare i file.'
    )
  })

  it('describes what people can do with a shared file', () => {
    expect(inviteSentence(['a@example.com', 'b@example.com'], 'Verbale.pdf', 'reader', false)).toBe(
      'a@example.com e b@example.com troveranno «Verbale.pdf» in Condivisi con me sul loro Drive e potranno aprirlo e scaricarlo.'
    )
  })
})
