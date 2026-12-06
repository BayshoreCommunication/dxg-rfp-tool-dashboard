import { safeCallbackPath } from './callbackUrl'

describe('safeCallbackPath', () => {
  it('keeps a path on this app, query included', () => {
    expect(safeCallbackPath('/proposals?tab=open')).toBe('/proposals?tab=open')
    expect(safeCallbackPath('/proposals/abc/access')).toBe('/proposals/abc/access')
  })

  it.each([
    [undefined],
    [['/a', '/b']],
    [''],
    ['dashboard'],
    ['https://evil.example'],
    ['//evil.example'],
    ['/\\evil.example'],
    ['/foo\\bar'],
    ['/\tevil'],
    ['/sign-in'],
    ['/sign-in?callbackUrl=%2Fdashboard'],
    ['/sign-up'],
  ])('sends %p to the dashboard', (value) => {
    expect(safeCallbackPath(value)).toBe('/dashboard')
  })
})
