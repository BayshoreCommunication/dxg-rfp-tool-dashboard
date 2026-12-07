import {
  USE_LINKED_PROVIDER,
  linkedProviderCode,
  linkedProviderMessage,
  linkedProviderNames,
  parseLinkedProviders,
  readLinkedProviderCode,
} from './linkedProvider'

describe('linkedProvider', () => {
  it('keeps only known providers, in order, once each', () => {
    expect(parseLinkedProviders(['microsoft', 'google', 'google', 'okta'])).toEqual(['google', 'microsoft'])
    expect(parseLinkedProviders('google')).toEqual([])
    expect(parseLinkedProviders(undefined)).toEqual([])
  })

  it('carries the providers through the sign-in error code and back', () => {
    expect(linkedProviderCode(['google'])).toBe('USE_LINKED_PROVIDER:google')
    expect(readLinkedProviderCode(linkedProviderCode(['google', 'microsoft']))).toEqual(['google', 'microsoft'])
    expect(readLinkedProviderCode(USE_LINKED_PROVIDER)).toEqual([])
    expect(readLinkedProviderCode('USE_LINKED_PROVIDER:evil')).toEqual([])
    expect(readLinkedProviderCode('WRONG_PASSWORD')).toBeNull()
    expect(readLinkedProviderCode(null)).toBeNull()
  })

  it('names the provider and never calls the password incorrect', () => {
    expect(linkedProviderNames(['microsoft'])).toBe('Microsoft')
    expect(linkedProviderNames([])).toBe('Google or Microsoft')
    expect(linkedProviderMessage(['google'])).toMatch(/Continue with Google/)
    for (const providers of [['google'], ['microsoft'], []] as const) {
      expect(linkedProviderMessage([...providers])).not.toMatch(/incorrect/i)
    }
  })
})
