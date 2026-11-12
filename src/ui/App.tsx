import { Component, createPortal } from 'preact/compat'
import { createRef } from 'preact'
import { FeatureStatus, doClassnames } from '@unoff/utils'
import {
  Bar,
  Button,
  Consent,
  ConsentConfiguration,
  Icon,
  Layout,
  layouts,
  SemanticMessage,
} from '@unoff/ui'
import './stylesheets/app.css'
import { getPricingPlans } from '../utils/pricingPlans'
import { sendPluginMessage } from '../utils/pluginMessage'
import { meterFor, areCreditsAppliedTo } from '../utils/meteredActions'
import isValidPaletteConfiguration from '../utils/isValidPaletteConfiguration'
import { resolveIsCompact, resolveIsMobile } from '../utils/isCompact'
import { getPortalTarget } from '../utils/getPortalTarget'
import computeMeteredCost from '../utils/computeMeteredCost'
import { chargeCredits } from '../utils/chargeCredits'
import { UserSession } from '../types/user'
import { Language } from '../types/translations'
import { Offer } from '../types/offers'
import {
  MeteredAction,
  NotificationMessage,
  PluginMessageData,
  UsageUnit,
} from '../types/messages'
import {
  BaseProps,
  Editor,
  AnnouncementsDigest,
  PlanStatus,
  ModalContext,
  Service,
  LicenseTrigger,
} from '../types/app'
import { takePendingRun } from '../stores/usage'
import { $selectionLayers } from '../stores/selection'
import { updatePresets } from '../stores/presets'
import {
  $canStylesDeepSync,
  $canTokensDeepSync,
  $canVariablesDeepSync,
  $isAPCADisplayed,
  $isAPCAIntervalDisplayed,
  $isOnboardingRead,
  $isSuggestedLanguageDisplayed,
  $isWCAGDisplayed,
  $isWCAGIntervalDisplayed,
  $palettesView,
  $userTheme,
} from '../stores/preferences'
import { $offers, getFeaturedOffer } from '../stores/offers'
import { $localPalettesCount } from '../stores/localPalettes'
import { initHistory, redo, teardownHistory, undo } from '../stores/history'
import { $creditsCount } from '../stores/credits'
import {
  $userConsent,
  getUserConsent,
  updateUserConsent,
  updateUserConsentWithData,
} from '../stores/consent'
import { getTolgee } from '../external/translation'
import getOffers from '../external/transactional/getOffers'
import {
  trackActionEvent,
  trackEditorEvent,
  trackLanguageEvent,
  trackPurchaseEvent,
  trackTrialEnablementEvent,
  trackUserConsentEvent,
} from '../external/tracking/eventsTracker'
import { setEditor } from '../external/tracking/client'
import validateUserLicenseKey from '../external/license/validateUserLicenseKey '
import checkAnnouncementsVersion from '../external/cms/checkAnnouncementsVersion'
import fetchUserEntitlements from '../external/auth/fetchUserEntitlements'
import checkConnectionStatus from '../external/auth/checkConnectionStatus'
import { getSupabase } from '../external/auth'
import { ConfigContextType } from '../config/ConfigContext'
import ManagePalette from './services/ManagePalette'
import CombineColors from './services/CombineColors'
import Shortcuts from './modules/Shortcuts'
import Modal from './contexts/Modal'
import {
  WithTranslation,
  WithTranslationProps,
} from './components/WithTranslation'
import { WithConfig, WithConfigProps } from './components/WithConfig'
import Feature from './components/Feature'

type AppProps = WithConfigProps & WithTranslationProps

export interface AppState extends BaseProps {
  isAccountSubscribed: boolean
  modalContext: ModalContext
  mustUserConsent: boolean
  announcements: AnnouncementsDigest
  notification: NotificationMessage
  licenseTrigger: LicenseTrigger
  pricingOrigin: string
  suggestedLanguage: Language | null
  isSuggestedLanguageDisplayed: boolean
  isLoaded: boolean
  isNotificationDisplayed: boolean
  onGoingStep: string
  localPalettesCount: number
  specialOffers: Offer[]
}

class App extends Component<AppProps, AppState> {
  private subsscribeSuggestedLanguage: (() => void) | undefined
  private subscribeSpecialOffers: (() => void) | undefined
  private subscribeUserConsent: (() => void) | undefined
  private subscribeCreditCount: (() => void) | undefined
  private isFirstCreditCountSubscription = true
  private managePaletteRef = createRef<ManagePalette>()

  static features = (
    planStatus: PlanStatus,
    config: ConfigContextType,
    service: Service,
    editor: Editor
  ) => ({
    BACKSTAGE_AUTHENTICATION: new FeatureStatus({
      features: config.features,
      featureName: 'BACKSTAGE_AUTHENTICATION',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
    MANAGE: new FeatureStatus({
      features: config.features,
      featureName: 'MANAGE',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
    COMBINE: new FeatureStatus({
      features: config.features,
      featureName: 'COMBINE',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
    USER_CONSENT: new FeatureStatus({
      features: config.features,
      featureName: 'USER_CONSENT',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
    SHORTCUTS: new FeatureStatus({
      features: config.features,
      featureName: 'SHORTCUTS',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
    HELP_ONBOARDING: new FeatureStatus({
      features: config.features,
      featureName: 'HELP_ONBOARDING',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
    HELP_ONBOARDING_AUTO_DISPLAY: new FeatureStatus({
      features: config.features,
      featureName: 'HELP_ONBOARDING_AUTO_DISPLAY',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
    HELP_ANNOUNCEMENTS: new FeatureStatus({
      features: config.features,
      featureName: 'HELP_ANNOUNCEMENTS',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
    USER_LANGUAGE_SUGGESTION: new FeatureStatus({
      features: config.features,
      featureName: 'USER_LANGUAGE_SUGGESTION',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
  })

  private get features() {
    return App.features(
      this.state.planStatus,
      this.props.config,
      this.state.service,
      this.state.editor
    )
  }

  constructor(props: AppProps) {
    super(props)
    this.state = {
      service: 'MANAGE',
      userSession: {
        connectionStatus: 'UNCONNECTED',
        userId: '',
        userFullName: '',
        userAvatar: '',
      },
      userIdentity: {
        id: '',
        fullName: '',
        avatar: '',
      },
      userConsent: getUserConsent(props.t),
      isAccountSubscribed: false,
      planStatus: 'UNPAID',
      trialStatus: 'UNUSED',
      trialRemainingTime: props.config.plan.trialTime,
      creditsCount: props.config.plan.creditsLimit,
      creditsRenewalDate: 0,
      editor: props.config.env.editor,
      modalContext: 'EMPTY',
      mustUserConsent: true,
      announcements: {
        version: '',
        status: 'NO_ANNOUNCEMENTS',
      },
      notification: {
        type: 'INFO',
        message: '',
        timer: 5000,
      },
      licenseTrigger: { type: 'ACTIVATE' },
      pricingOrigin: 'UNKNOWN',
      suggestedLanguage: null,
      isSuggestedLanguageDisplayed: true,
      isLoaded: false,
      isNotificationDisplayed: false,
      documentWidth: document.documentElement.clientWidth,
      isCompact: resolveIsCompact(document.documentElement.clientWidth),
      isMobile: resolveIsMobile(document.documentElement.clientWidth),
      onGoingStep: 'app started',
      localPalettesCount: 0,
      specialOffers: [],
    }
  }

  // Lifecycle
  componentDidMount = async () => {
    // Load
    updateUserConsent(this.props.t)
    sendPluginMessage(
      {
        pluginMessage: {
          type: 'LOAD_DATA',
          data: {
            userConsent: $userConsent.get(),
          },
        },
      },
      '*'
    )
    sendPluginMessage(
      {
        pluginMessage: {
          type: 'GET_PALETTES',
        },
      },
      '*'
    )

    initHistory()

    if (this.props.config.env.isPolarEnabled)
      getOffers([
        this.props.config.plan.storeProWeekId,
        this.props.config.plan.storeProMonthId,
        this.props.config.plan.storeProYearId,
        this.props.config.plan.storeProLifetimeId,
      ])
        .then((offers) => $offers.set(offers))
        .catch(() => undefined)
    this.subscribeSpecialOffers = $offers.subscribe((offers) =>
      this.setState({ specialOffers: [...offers] })
    )

    this.subsscribeSuggestedLanguage = $isSuggestedLanguageDisplayed.subscribe(
      (value) => {
        this.setState({
          isSuggestedLanguageDisplayed: value,
        })
      }
    )
    this.subscribeUserConsent = $userConsent.subscribe((value) => {
      this.setState({ userConsent: [...value] })
    })
    this.subscribeCreditCount = $creditsCount.subscribe((value) => {
      if (this.isFirstCreditCountSubscription) {
        this.isFirstCreditCountSubscription = false
        return
      }

      let adjustedValue = value
      if (adjustedValue < 0) adjustedValue = 0
      this.setState({ creditsCount: adjustedValue })

      sendPluginMessage(
        {
          pluginMessage: {
            type: 'SET_ITEMS',
            items: [
              {
                key: 'credits_count',
                value: adjustedValue,
              },
            ],
          },
          pluginId: this.props.config.env.pluginId,
        },
        this.props.config.urls.platformUrl
      )
    })

    this.setState({
      userConsent: $userConsent.get(),
    })

    // Authentication
    if (
      getSupabase() !== null &&
      this.features.BACKSTAGE_AUTHENTICATION.isActive()
    )
      getSupabase()?.auth.onAuthStateChange((event, session) => {
        const actions: {
          [action: string]: () => void
        } = {
          SIGNED_IN: () => {
            const userId = session?.user.id || ''
            this.setState({
              userSession: {
                connectionStatus: 'CONNECTED',
                userId,
                userFullName:
                  session?.user.user_metadata.full_name ||
                  'Anonymous Palette Wizard',
                userAvatar:
                  session?.user.user_metadata.avatar_url ||
                  `https://www.gravatar.com/avatar/${session?.user.id}?d=identicon`,
              },
            })
            if (userId)
              fetchUserEntitlements(userId)
                .then((result) => {
                  if (result?.planStatus)
                    this.setState({
                      planStatus:
                        result.planStatus === 'PAID'
                          ? 'PAID'
                          : this.state.planStatus,
                      isAccountSubscribed: result.planStatus === 'PAID',
                    })
                })
                .catch((error) => {
                  console.error(error)
                })
          },
          TOKEN_REFRESHED: () => {
            this.setState({
              userSession: {
                connectionStatus: 'CONNECTED',
                userId: session?.user.id || '',
                userFullName:
                  session?.user.user_metadata.full_name ||
                  'Anonymous Palette Wizard',
                userAvatar:
                  session?.user.user_metadata.avatar_url ||
                  `https://www.gravatar.com/avatar/${session?.user.id}?d=identicon`,
              },
            })

            sendPluginMessage(
              {
                pluginMessage: {
                  type: 'SET_ITEMS',
                  items: [
                    {
                      key: 'supabase_access_token',
                      value: session?.access_token,
                    },
                    {
                      key: 'supabase_refresh_token',
                      value: session?.refresh_token,
                    },
                  ],
                },
                pluginId: this.props.config.env.pluginId,
              },
              this.props.config.urls.platformUrl
            )
          },
          SIGNED_OUT: () => {
            sendPluginMessage(
              {
                pluginMessage: {
                  type: 'DELETE_ITEMS',
                  items: ['supabase_access_token', 'supabase_refresh_token'],
                },
                pluginId: this.props.config.env.pluginId,
              },
              this.props.config.urls.platformUrl
            )
            this.setState({
              userSession: {
                connectionStatus: 'UNCONNECTED',
                userId: '',
                userFullName: '',
                userAvatar: '',
              },
              planStatus: this.state.isAccountSubscribed
                ? 'UNPAID'
                : this.state.planStatus,
            })
          },
        }

        return actions[event]?.()
      })

    // Listener
    window.addEventListener(
      'platformMessage',
      this.handleMessage as EventListener
    )
    window.addEventListener('resize', this.handleResize)
    window.addEventListener('keydown', this.handleKeydown)
  }

  componentWillUnmount = () => {
    if (this.subsscribeSuggestedLanguage) this.subsscribeSuggestedLanguage()
    if (this.subscribeSpecialOffers) this.subscribeSpecialOffers()
    if (this.subscribeUserConsent) this.subscribeUserConsent()
    if (this.subscribeCreditCount) this.subscribeCreditCount()

    teardownHistory()

    window.removeEventListener(
      'platformMessage',
      this.handleMessage as EventListener
    )
    window.removeEventListener('resize', this.handleResize)
    window.removeEventListener('keydown', this.handleKeydown)
  }

  handleKeydown = (e: KeyboardEvent) => {
    if (!(e.metaKey || e.ctrlKey)) return
    if (e.key !== 'z' && e.key !== 'Z') return

    const active = document.activeElement
    if (
      active instanceof HTMLInputElement ||
      active instanceof HTMLTextAreaElement ||
      (active instanceof HTMLElement && active.isContentEditable)
    )
      return

    e.preventDefault()
    if (e.shiftKey) redo()
    else undo()
  }

  // Handlers
  handleResize = () => {
    this.setState({
      documentWidth: document.documentElement.clientWidth,
      isCompact: resolveIsCompact(document.documentElement.clientWidth),
      isMobile: resolveIsMobile(document.documentElement.clientWidth),
    })
  }
  handleMessage = (e: CustomEvent<PluginMessageData>) => {
    const path = e.detail

    try {
      const switchService = () => {
        this.setState({
          service: path.data.service,
          onGoingStep: `service switched to ${path.data.service}`,
        })
      }

      const setTheme = () => {
        document.documentElement.setAttribute('data-mode', path.data.theme)
      }

      const openInBrowser = () => {
        window
          .open(path.data.url, !path.data.isNewTab ? '_self' : '_blank')
          ?.focus()
      }

      const checkUserAuthentication = async () => {
        this.setState({
          userIdentity: {
            id: path.data.id,
            fullName: path.data.fullName,
            avatar: path.data.avatar,
          },
        })
        if (this.features.BACKSTAGE_AUTHENTICATION.isActive())
          await checkConnectionStatus(
            path.data.accessToken,
            path.data.refreshToken
          ).catch((error) => {
            console.error(error)
          })
      }

      const checkUserConsent = () => {
        this.setState({
          mustUserConsent: path.data.mustUserConsent,
        })
        updateUserConsentWithData(this.props.t, path.data.userConsent)
      }

      const checkUserPreferences = () => {
        setTimeout(() => this.setState({ isLoaded: true }), 2000)
        $isWCAGDisplayed.set(path.data.isWCAGDisplayed)
        $isAPCADisplayed.set(path.data.isAPCADisplayed)
        $isWCAGIntervalDisplayed.set(path.data.isWCAGIntervalDisplayed)
        $isAPCAIntervalDisplayed.set(path.data.isAPCAIntervalDisplayed)
        $canStylesDeepSync.set(path.data.canDeepSyncStyles)
        $canVariablesDeepSync.set(path.data.canDeepSyncVariables)
        $canTokensDeepSync.set(path.data.canDeepSyncTokens)
        $isSuggestedLanguageDisplayed.set(
          path.data.isSuggestedLanguageDisplayed
        )
        $isOnboardingRead.set(path.data.isOnboardingRead)
        $userTheme.set(path.data.userTheme ?? 'system')
        $palettesView.set(path.data.palettesView ?? 'LIST')

        this.onDetectBrowserLanguage(path.data.userLanguage)

        getTolgee()
          .changeLanguage(path.data.userLanguage)
          .then(() => {
            document.documentElement.setAttribute(
              'lang',
              path.data.userLanguage ?? this.props.config.lang
            )
            updatePresets(this.props.t)
            updateUserConsent(this.props.t)
          })
      }

      const checkUserLicense = () => {
        validateUserLicenseKey({
          corsWorkerUrl: this.props.config.urls.corsWorkerUrl,
          storeApiUrl: this.props.config.urls.storeApiUrl,
          licenseKey: path.data.licenseKey,
          instanceId: path.data.instanceId,
        }).then((isValid: boolean) => {
          this.setState({
            planStatus: isValid ? 'PAID' : this.state.planStatus,
            trialStatus: isValid ? 'SUSPENDED' : this.state.trialStatus,
          })
        })
      }

      const checkEditor = () => {
        this.setState({ editor: path.data.editor })
        setEditor(path.data.editor)
        setTimeout(
          () =>
            trackEditorEvent(
              this.props.config.env.isMixpanelEnabled,
              this.state.userSession.userId,
              this.state.userIdentity.id,
              this.state.planStatus,
              this.state.userConsent.find(
                (consent) => consent.id === 'mixpanel'
              )?.isConsented ?? false
            ),
          1000
        )
      }

      const checkTrialStatus = () =>
        path.data.planStatus !== undefined
          ? this.setState({
              planStatus:
                path.data.planStatus === 'PAID'
                  ? 'PAID'
                  : this.state.planStatus,
              trialStatus: path.data.trialStatus,
              trialRemainingTime: path.data.trialRemainingTime,
            })
          : this.setState({
              trialStatus: path.data.trialStatus,
              trialRemainingTime: path.data.trialRemainingTime,
            })

      const checkCredits = () => {
        $creditsCount.set(path.data.creditsCount)
        this.setState({
          creditsCount: path.data.creditsCount,
          creditsRenewalDate: path.data.creditsRenewalDate,
        })
      }

      const exposePalettes = () => {
        const count = Array.isArray(path.data)
          ? (path.data as Array<unknown>).filter(isValidPaletteConfiguration)
              .length
          : 0
        $localPalettesCount.set(count)
        this.setState({
          localPalettesCount: count,
        })
      }

      const checkAnnouncements = () => {
        checkAnnouncementsVersion(
          this.props.config.urls.announcementsWorkerUrl,
          this.props.config.env.announcementsDbId
        ).then((version: string) => {
          this.setState({
            announcements: {
              version: version,
              status: 'NO_ANNOUNCEMENTS',
            },
          })
          sendPluginMessage(
            {
              pluginMessage: {
                type: 'CHECK_ANNOUNCEMENTS_STATUS',
                data: {
                  version: version,
                },
              },
            },
            '*'
          )
        })
      }

      const postMessage = () =>
        this.setState({
          isNotificationDisplayed: true,
          notification: {
            type: path.data.type,
            message: path.data.message,
            timer: path.data.timer === undefined ? 5000 : path.data.timer,
          },
        })

      const reportUsage = () => {
        const action = path.data?.action as MeteredAction | undefined
        if (!action) return

        const pendingRun = takePendingRun(action)
        const meter =
          this.props.config.plan.meters[meterFor(action, pendingRun?.view)]
        if (!meter) return

        const usage = (path.data.usage ?? {}) as Partial<
          Record<UsageUnit, number>
        >
        const cost = computeMeteredCost(meter, usage)
        const units = Object.values(usage).reduce(
          (sum, count) => sum + (Number.isFinite(count) ? (count ?? 0) : 0),
          0
        )
        const isCreditsEnabled = areCreditsAppliedTo(
          this.props.config,
          this.state.planStatus
        )

        const tracking = {
          isMixpanelEnabled: this.props.config.env.isMixpanelEnabled,
          userSessionId: this.state.userSession.userId,
          userIdentityId: this.state.userIdentity.id,
          planStatus: this.state.planStatus,
          consent:
            this.state.userConsent.find((consent) => consent.id === 'mixpanel')
              ?.isConsented ?? false,
        }

        if (isCreditsEnabled)
          chargeCredits(cost, pendingRun?.feature ?? action, tracking)

        if (pendingRun)
          trackActionEvent(
            this.props.config.env.isMixpanelEnabled,
            this.state.userSession.userId,
            this.state.userIdentity.id,
            this.state.planStatus,
            this.state.userConsent.find((consent) => consent.id === 'mixpanel')
              ?.isConsented ?? false,
            {
              feature: pendingRun.feature,
              units,
              creditsCharged: isCreditsEnabled ? cost : 0,
            }
          )
      }

      const measureSelection = () =>
        $selectionLayers.set(
          Math.max(0, Math.floor(Number(path.data?.layers) || 0))
        )

      const handleAnnouncements = () => {
        this.setState({
          modalContext:
            path.data.status !== 'DISPLAY_ANNOUNCEMENTS_DIALOG' ||
            !this.features.HELP_ANNOUNCEMENTS.isActive()
              ? 'EMPTY'
              : 'ANNOUNCEMENTS',
          announcements: {
            version: this.state.announcements.version,
            status: path.data.status,
          },
        })
      }

      const handleOnboarding = () => {
        this.setState({
          modalContext:
            path.data.status !== 'DISPLAY_ONBOARDING_DIALOG' ||
            !this.features.HELP_ONBOARDING_AUTO_DISPLAY.isActive()
              ? 'EMPTY'
              : 'ONBOARDING',
        })
      }

      const getTrial = () =>
        this.setState({
          modalContext: 'TRY',
        })

      const enableTrial = () => {
        this.setState({
          planStatus: 'PAID',
          trialStatus: 'PENDING',
          modalContext: 'WELCOME_TO_TRIAL',
        })

        trackTrialEnablementEvent(
          this.props.config.env.isMixpanelEnabled,
          this.state.userSession.userId,
          this.state.userIdentity.id,
          this.state.planStatus,
          this.state.userConsent.find((consent) => consent.id === 'mixpanel')
            ?.isConsented ?? false,
          {
            date: path.data.date,
            trialTime: path.data.trialTime,
          }
        )
      }

      const getPricing = () =>
        this.setState({
          modalContext: 'PRICING',
          licenseTrigger: path.data.licenseTrigger,
          pricingOrigin: path.data.origin ?? 'UNKNOWN',
        })

      const getLicense = () =>
        this.setState({
          modalContext: 'LICENSE',
        })

      const enableProPlan = () =>
        this.setState({
          planStatus: 'PAID',
        })

      const leaveProPlan = () =>
        this.setState({
          planStatus: 'UNPAID',
        })

      const welcomeToPro = () => {
        this.setState({
          planStatus: 'PAID',
          modalContext: 'WELCOME_TO_PRO',
          trialStatus:
            this.state.trialStatus !== 'UNUSED'
              ? 'SUSPENDED'
              : this.state.trialStatus,
        })

        trackPurchaseEvent(
          this.props.config.env.isMixpanelEnabled,
          this.state.userSession.userId,
          this.state.userIdentity.id,
          this.state.planStatus,
          this.state.userConsent.find((consent) => consent.id === 'mixpanel')
            ?.isConsented ?? false
        )
      }

      const signOut = (data: UserSession) =>
        this.setState({
          userSession: data,
          isAccountSubscribed: false,
          ...(this.state.isAccountSubscribed && { planStatus: 'UNPAID' }),
        })

      const reportError = () => console.error(path.data)

      const actions: {
        [action: string]: () => void
      } = {
        SWITCH_SERVICE: () => switchService(),
        SET_THEME: () => setTheme(),
        OPEN_IN_BROWSER: () => openInBrowser(),
        CHECK_USER_AUTHENTICATION: () => checkUserAuthentication(),
        CHECK_USER_CONSENT: () => checkUserConsent(),
        CHECK_USER_PREFERENCES: () => checkUserPreferences(),
        CHECK_USER_LICENSE: () => checkUserLicense(),
        CHECK_EDITOR: () => checkEditor(),
        CHECK_TRIAL_STATUS: () => checkTrialStatus(),
        CHECK_CREDITS: () => checkCredits(),
        EXPOSE_PALETTES: () => exposePalettes(),
        CHECK_ANNOUNCEMENTS_VERSION: () => checkAnnouncements(),
        POST_MESSAGE: () => postMessage(),
        REPORT_USAGE: () => reportUsage(),
        SELECTION_MEASURED: () => measureSelection(),
        PUSH_ANNOUNCEMENTS_STATUS: () => handleAnnouncements(),
        PUSH_ONBOARDING_STATUS: () => handleOnboarding(),
        GET_TRIAL: () => getTrial(),
        ENABLE_TRIAL: () => enableTrial(),
        GET_PRICING: () => getPricing(),
        GET_LICENSE: () => getLicense(),
        ENABLE_PRO_PLAN: () => enableProPlan(),
        LEAVE_PRO_PLAN: () => leaveProPlan(),
        WELCOME_TO_PRO: () => welcomeToPro(),
        SIGN_OUT: () => signOut(path?.data),
        REPORT_ERROR: () => reportError(),
        DEFAULT: () => null,
      }

      return actions[path.type ?? 'DEFAULT']?.()
    } catch (error) {
      console.error(error)
      return
    }
  }

  userConsentHandler = (e: Array<ConsentConfiguration>) => {
    this.setState({
      userConsent: e,
      mustUserConsent: false,
    })

    sendPluginMessage(
      {
        pluginMessage: {
          type: 'SET_ITEMS',
          items: [
            {
              key: 'mixpanel_user_consent',
              value: e.find((consent) => consent.id === 'mixpanel')
                ?.isConsented,
            },
            {
              key: 'user_consent_version',
              value: this.props.config.versions.userConsentVersion,
            },
          ],
        },
        pluginId: this.props.config.env.pluginId,
      },
      this.props.config.urls.platformUrl
    )

    trackUserConsentEvent(
      this.props.config.env.isMixpanelEnabled,
      this.props.config.versions.userConsentVersion,
      e
    )
  }

  acceptSuggestedLanguageHandler = () => {
    if (!this.state.suggestedLanguage) return

    const tolgee = getTolgee()
    tolgee.changeLanguage(this.state.suggestedLanguage).then(() => {
      updatePresets(this.props.t)
      updateUserConsent(this.props.t)
    })

    document.documentElement.setAttribute(
      'lang',
      this.state.suggestedLanguage ?? this.props.config.lang
    )

    sendPluginMessage(
      {
        pluginMessage: {
          type: 'UPDATE_LANGUAGE',
          data: {
            lang: this.state.suggestedLanguage,
          },
        },
      },
      '*'
    )

    this.onDismissLanguageBannerHandler()

    trackLanguageEvent(
      this.props.config.env.isMixpanelEnabled,
      this.state.userSession.userId,
      this.state.userIdentity.id,
      this.state.planStatus,
      this.state.userConsent.find((consent) => consent.id === 'mixpanel')
        ?.isConsented ?? false,
      { lang: this.state.suggestedLanguage }
    )

    this.setState({
      isSuggestedLanguageDisplayed: false,
      suggestedLanguage: null,
    })
  }

  getLanguageSuggestionKey = (language: Language | null): string => {
    const langCodeMap: { [key in Language]?: string } = {
      'en-US': 'en',
      'pt-BR': 'pt',
      'fr-FR': 'fr',
      'zh-Hans-CN': 'zh',
      'es-ES': 'es',
      'ja-JP': 'ja',
      'ko-KR': 'ko',
    }
    return language ? langCodeMap[language] || '' : ''
  }

  getSuggestedLanguageMessage = (): string => {
    const langCode = this.getLanguageSuggestionKey(this.state.suggestedLanguage)
    return langCode
      ? this.props.t(`user.language.suggestion.${langCode}.message`)
      : ''
  }

  getSuggestedLanguageCta = (): string => {
    const langCode = this.getLanguageSuggestionKey(this.state.suggestedLanguage)
    return langCode
      ? this.props.t(`user.language.suggestion.${langCode}.cta`)
      : ''
  }

  // Direct Actions
  onDetectBrowserLanguage = (userLanguage: Language) => {
    const browserLang = navigator.language
    const currentLang = userLanguage

    const languageMapping: { [key: string]: Language } = {
      'en-US': 'en-US',
      en: 'en-US',
      'pt-BR': 'pt-BR',
      pt: 'pt-BR',
      'fr-FR': 'fr-FR',
      fr: 'fr-FR',
      'zh-Hans-CN': 'zh-Hans-CN',
      zh: 'zh-Hans-CN',
      'es-ES': 'es-ES',
      es: 'es-ES',
      'ja-JP': 'ja-JP',
      ja: 'ja-JP',
      'ko-KR': 'ko-KR',
      ko: 'ko-KR',
    }

    const suggestedLang =
      languageMapping[browserLang] || languageMapping[browserLang.split('-')[0]]

    if (
      suggestedLang &&
      suggestedLang !== currentLang &&
      (!userLanguage || suggestedLang !== userLanguage)
    )
      this.setState({
        suggestedLanguage: suggestedLang,
      })
  }

  onDismissLanguageBannerHandler = () => {
    this.setState({
      isSuggestedLanguageDisplayed: false,
      suggestedLanguage: null,
    })

    sendPluginMessage(
      {
        pluginMessage: {
          type: 'SET_ITEMS',
          items: [
            {
              key: 'is_suggested_language_displayed',
              value: false,
            },
          ],
        },
      },
      '*'
    )
  }

  getSpecialOfferTag = () => {
    if (this.state.planStatus !== 'UNPAID') return undefined
    const offer = getFeaturedOffer(
      this.state.specialOffers,
      getPricingPlans(
        this.state.planStatus,
        this.props.config,
        this.state.service,
        this.state.editor
      ).map((plan) => plan.productId)
    )
    return offer
      ? `${offer.discountCode ?? offer.eventName} → −${offer.percentOff}%`
      : undefined
  }

  // Render
  render() {
    let fragment

    switch (this.state.service) {
      case 'MANAGE': {
        fragment = (
          <Feature isActive={this.features.MANAGE.isActive()}>
            <ManagePalette
              ref={this.managePaletteRef}
              {...this.state}
              {...this.props}
              appData={this.state}
            />
          </Feature>
        )
        break
      }
      case 'COMBINE': {
        fragment = (
          <Feature isActive={this.features.COMBINE.isActive()}>
            <CombineColors
              {...this.props}
              {...this.state}
              onChangeService={(e) => this.setState({ ...e })}
            />
          </Feature>
        )
        break
      }
    }

    const numberOfActiveServices =
      (this.features.MANAGE.isActive() ? 1 : 0) +
      (this.features.COMBINE.isActive() ? 1 : 0)

    if (this.state.isLoaded)
      return (
        <main
          className={doClassnames([
            'ui',
            this.props.config.env.isEmbed && 'ui--embed',
          ])}
          inert={
            this.state.modalContext !== 'EMPTY' ||
            (this.state.mustUserConsent &&
              this.features.USER_CONSENT.isActive())
          }
        >
          <Layout
            id="services"
            column={[
              ...(numberOfActiveServices > 1
                ? [
                    {
                      node: (
                        <Bar
                          id="services-nav"
                          leftPartSlot={
                            <div className={layouts['stackbar--medium']}>
                              <Feature
                                isActive={this.features.MANAGE.isActive()}
                              >
                                <Button
                                  type="icon"
                                  icon="colors"
                                  state={
                                    this.state.service === 'MANAGE'
                                      ? 'selected'
                                      : undefined
                                  }
                                  helper={{
                                    label: this.props.t('services.manage'),
                                  }}
                                  action={() =>
                                    this.setState({
                                      service: 'MANAGE',
                                    })
                                  }
                                />
                              </Feature>
                              <Feature
                                isActive={this.features.COMBINE.isActive()}
                              >
                                <Button
                                  type="icon"
                                  icon="ai"
                                  state={
                                    this.state.service === 'COMBINE'
                                      ? 'selected'
                                      : undefined
                                  }
                                  helper={{
                                    label: this.props.t('services.combine'),
                                  }}
                                  action={() =>
                                    this.setState({
                                      service: 'COMBINE',
                                    })
                                  }
                                />
                              </Feature>
                            </div>
                          }
                          isVertical
                        />
                      ),
                      typeModifier: ['FIXED', 'BLANK'] as ('FIXED' | 'BLANK')[],
                      fixedWidth: 'var(--bar-min-height)',
                    },
                  ]
                : []),
              {
                node: fragment,
                typeModifier: 'BLANK',
              },
            ]}
            isFullHeight
            isFullWidth
          />
          <Feature
            isActive={
              this.features.USER_LANGUAGE_SUGGESTION.isActive() &&
              this.state.isSuggestedLanguageDisplayed &&
              this.state.suggestedLanguage !== null
            }
          >
            <SemanticMessage
              type="INFO"
              message={this.getSuggestedLanguageMessage()}
              actionsSlot={
                <>
                  <Button
                    type="secondary"
                    label={this.getSuggestedLanguageCta()}
                    action={this.acceptSuggestedLanguageHandler}
                  />
                  <Button
                    type="icon"
                    icon="close"
                    action={this.onDismissLanguageBannerHandler}
                  />
                </>
              }
              isAnchored
            />
          </Feature>
          <Feature isActive={this.features.SHORTCUTS.isActive()}>
            <Shortcuts
              {...this.props}
              {...this.state}
              onReOpenAnnouncements={(e) => this.setState({ ...e })}
              onReOpenOnboarding={() => {
                this.managePaletteRef.current?.onStartTour()
              }}
              onReOpenReport={(e) => this.setState({ ...e })}
              onReOpenStore={(e) => this.setState({ ...e })}
              onReOpenAbout={(e) => this.setState({ ...e })}
              onReOpenPreferences={(e) => this.setState({ ...e })}
              onReOpenLicense={(e) => this.setState({ ...e })}
              onReOpenChat={(e) => this.setState({ ...e })}
              onReOpenFeedback={(e) => this.setState({ ...e })}
              onUpdateConsent={(e) => this.setState({ ...e })}
              onUpdateLanguage={(e) => this.setState({ ...e })}
              offerTag={this.getSpecialOfferTag()}
            />
          </Feature>
          <Feature isActive={this.state.modalContext !== 'EMPTY'}>
            {getPortalTarget('modal') &&
              createPortal(
                <div
                  inert={
                    this.state.mustUserConsent &&
                    this.features.USER_CONSENT.isActive()
                  }
                >
                  <Modal
                    {...this.props}
                    {...this.state}
                    context={this.state.modalContext}
                    onChangePublication={(e) => this.setState({ ...e })}
                    onManageLicense={(e) => this.setState({ ...e })}
                    onSkipAndResetPalette={(e) => this.setState({ ...e })}
                    onSubscribe={(e) => this.setState({ ...e })}
                    onClose={() =>
                      this.setState({
                        modalContext: 'EMPTY',
                        announcements: {
                          version: this.state.announcements.version,
                          status: 'NO_ANNOUNCEMENTS',
                        },
                      })
                    }
                  />
                </div>,
                getPortalTarget('modal') ?? document.createElement('app')
              )}
          </Feature>
          <Feature isActive={this.state.isNotificationDisplayed}>
            {getPortalTarget('toast') &&
              createPortal(
                <Modal
                  {...this.props}
                  {...this.state}
                  context="NOTIFICATION"
                  onChangePublication={(e) => this.setState({ ...e })}
                  onManageLicense={(e) => this.setState({ ...e })}
                  onSkipAndResetPalette={(e) => this.setState({ ...e })}
                  onSubscribe={(e) => this.setState({ ...e })}
                  onClose={() =>
                    this.setState({
                      isNotificationDisplayed: false,
                      notification: {
                        type: 'INFO',
                        message: '',
                        timer: 5000,
                      },
                    })
                  }
                />,
                getPortalTarget('toast') ?? document.createElement('app')
              )}
          </Feature>
          <Feature
            isActive={
              this.state.mustUserConsent &&
              this.features.USER_CONSENT.isActive()
            }
          >
            {getPortalTarget('modal') &&
              createPortal(
                <Consent
                  welcomeMessage={this.props.t('user.cookies.welcome')}
                  vendorsMessage={this.props.t('user.cookies.vendors')}
                  privacyPolicy={{
                    label: this.props.t('user.cookies.privacyPolicy'),
                    action: () =>
                      sendPluginMessage(
                        {
                          pluginMessage: {
                            type: 'OPEN_IN_BROWSER',
                            data: {
                              url: this.props.config.urls.privacyUrl,
                            },
                          },
                        },
                        '*'
                      ),
                  }}
                  moreDetailsLabel={this.props.t('user.cookies.customize')}
                  lessDetailsLabel={this.props.t('user.cookies.back')}
                  consentActions={{
                    consent: {
                      label: this.props.t('user.cookies.consent'),
                      action: this.userConsentHandler,
                    },
                    deny: {
                      label: this.props.t('user.cookies.deny'),
                      action: this.userConsentHandler,
                    },
                    save: {
                      label: this.props.t('user.cookies.save'),
                      action: this.userConsentHandler,
                    },
                  }}
                  validVendor={{
                    name: this.props.t('vendors.functional.name'),
                    id: 'functional',
                    icon: '',
                    description: this.props.t('vendors.functional.description'),
                    isConsented: true,
                  }}
                  vendorsList={this.state.userConsent}
                  canBeClosed
                  closeLabel={this.props.t('user.cookies.close')}
                  onClose={() => this.setState({ mustUserConsent: false })}
                />,
                getPortalTarget('modal') ?? document.createElement('app')
              )}
          </Feature>
        </main>
      )
    else
      return (
        <main
          className={doClassnames([
            'ui',
            this.props.config.env.isEmbed && 'ui--embed',
          ])}
        >
          <div className={layouts.centered}>
            <Icon
              type="PICTO"
              iconName="spinner"
            />
          </div>
        </main>
      )
  }
}

export default WithTranslation(WithConfig(App))
