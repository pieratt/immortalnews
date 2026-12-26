import { htmlHasPromotableShell } from './promoteObjectMasters'

describe('promoteObjectMasters helpers', () => {
  it('detects a style block worth promoting', () => {
    expect(htmlHasPromotableShell('<html><style>.x{color:red}</style></html>')).toBe(true)
    expect(htmlHasPromotableShell('<html><body>no css</body></html>')).toBe(false)
  })
})
