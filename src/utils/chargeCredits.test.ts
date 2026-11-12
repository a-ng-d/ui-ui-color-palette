import { beforeEach, describe, expect, it, vi } from 'vitest'
import { $creditsCount } from '../stores/credits'
import { trackCreditEvent } from '../external/tracking/eventsTracker'
import { chargeCredits, CreditTracking } from './chargeCredits'

vi.mock('../external/tracking/eventsTracker', () => ({
  trackCreditEvent: vi.fn(),
}))

const tracking: CreditTracking = {
  isMixpanelEnabled: true,
  userSessionId: 's',
  userIdentityId: 'i',
  planStatus: 'UNPAID',
  consent: true,
}

const types = () =>
  vi.mocked(trackCreditEvent).mock.calls.map((call) => call[5].type)

describe('chargeCredits', () => {
  beforeEach(() => {
    vi.mocked(trackCreditEvent).mockClear()
    $creditsCount.set(10)
  })

  it('tracks nothing while credits remain', () => {
    chargeCredits(3, 'SIMULATE_PALETTE', tracking)
    chargeCredits(0, 'SIMULATE_PALETTE', tracking)
    expect(types()).toEqual([])
    expect($creditsCount.get()).toBe(7)
  })

  it('fires EXHAUSTED once, on the charge that empties the balance', () => {
    chargeCredits(4, 'SYNC_STYLES', tracking)
    chargeCredits(6, 'GENERATE_SHEET', tracking)
    expect(types()).toEqual(['EXHAUSTED'])
    expect(vi.mocked(trackCreditEvent).mock.calls[0][5]).toEqual({
      type: 'EXHAUSTED',
      feature: 'GENERATE_SHEET',
      cost: 6,
    })
  })

  it('does not fire again when the balance is already 0', () => {
    $creditsCount.set(0)
    chargeCredits(5, 'SIMULATE_PALETTE', tracking)
    expect(types()).toEqual([])
  })

  it('clamps the balance at 0 and still fires EXHAUSTED', () => {
    expect(chargeCredits(25, 'SYNC_VARIABLES', tracking)).toBe(0)
    expect($creditsCount.get()).toBe(0)
    expect(types()).toEqual(['EXHAUSTED'])
  })
})
