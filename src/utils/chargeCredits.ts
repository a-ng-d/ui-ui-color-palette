import { PlanStatus } from '../types/app'
import { $creditsCount } from '../stores/credits'
import { trackCreditEvent } from '../external/tracking/eventsTracker'

export interface CreditTracking {
  isMixpanelEnabled: boolean
  userSessionId: string
  userIdentityId: string
  planStatus: PlanStatus
  consent: boolean
}

// Deducts a metered cost from the balance (never below 0) and tracks the
// moment the balance runs out: once, on the run that empties it.
export const chargeCredits = (
  cost: number,
  feature: string,
  tracking: CreditTracking
): number => {
  const balanceBefore = $creditsCount.get()
  const balanceAfter = Math.max(0, balanceBefore - cost)

  $creditsCount.set(balanceAfter)

  if (balanceBefore > 0 && balanceAfter === 0)
    trackCreditEvent(
      tracking.isMixpanelEnabled,
      tracking.userSessionId,
      tracking.userIdentityId,
      tracking.planStatus,
      tracking.consent,
      { type: 'EXHAUSTED', feature, cost }
    )

  return balanceAfter
}
