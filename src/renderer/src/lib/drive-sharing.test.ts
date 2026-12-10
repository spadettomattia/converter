import { isValidEmail } from './drive-sharing'

describe('isValidEmail', () => {
  it.each(['mario@example.com', 'm.rossi+drive@studio.example.co.uk', 'A@B.IT'])(
    'accepts %s',
    (value) => {
      expect(isValidEmail(value)).toBe(true)
    }
  )

  it.each([
    'mario',
    'mario@',
    'mario@example',
    'mario@example.',
    'mario@example.c',
    'mario@example.c0m',
    'mario@.com',
    'mario@exa..mple.com',
    '@example.com',
    'ma rio@example.com',
    `${'a'.repeat(250)}@example.com`
  ])('rejects %s', (value) => {
    expect(isValidEmail(value)).toBe(false)
  })
})
