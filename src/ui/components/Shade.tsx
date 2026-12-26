import { PureComponent } from 'preact/compat'
import { createRef, RefObject } from 'preact'
import chroma from 'chroma-js'
import {
  ColorConfiguration,
  HexModel,
  LockedSourceColorsConfiguration,
  SourceColorConfiguration,
  TextColorsThemeConfiguration,
  VisionSimulationModeConfiguration,
} from '@yelbolt/engine-ui-color-palette'
import { doClassnames, FeatureStatus } from '@unoff/utils'
import { Button, Chip, ColorChip, Icon, layouts, Tooltip } from '@unoff/ui'
import { resolveShadeContrast } from '../../utils/resolveShadeContrast'
import { sendPluginMessage } from '../../utils/pluginMessage'
import {
  areCreditsAppliedTo,
  isCreditsExhausted,
} from '../../utils/meteredActions'
import { computeMeteredCost } from '../../utils/computeMeteredCost'
import { chargeCredits, CreditTracking } from '../../utils/chargeCredits'
import {
  BaseProps,
  Editor,
  Mode,
  PlanStatus,
  ScoreFilterStatus,
  Service,
} from '../../types/app'
import { $creditsCount } from '../../stores/credits'
import { trackPreviewManagementEvent } from '../../external/tracking/eventsTracker'
import { ConfigContextType } from '../../config/ConfigContext'
import { WithTranslationProps } from './WithTranslation'
import { WithConfigProps } from './WithConfig'
import Feature from './Feature'

interface ShadeProps extends BaseProps, WithConfigProps, WithTranslationProps {
  mode: Mode
  index: number
  color: HexModel
  scaleName: string
  sourceColor: SourceColorConfiguration | ColorConfiguration
  minDistanceIndex: number
  isWCAGDisplayed: boolean
  isAPCADisplayed: boolean
  isWCAGIntervalDisplayed: boolean
  isAPCAIntervalDisplayed: boolean
  areSourceColorsLocked: LockedSourceColorsConfiguration
  visionSimulationMode: VisionSimulationModeConfiguration
  textColorsTheme: TextColorsThemeConfiguration<'HEX'>
  scoreFilters: {
    lightWCAG: ScoreFilterStatus
    lightAPCA: ScoreFilterStatus
    darkWCAG: ScoreFilterStatus
    darkAPCA: ScoreFilterStatus
  }
  totalColors?: number
  colorIndex?: number
  allColors?: Array<{
    sourceColor: SourceColorConfiguration | ColorConfiguration
    scaledColors: HexModel[]
  }>
  isDialogOpen?: boolean
  isSelected?: boolean
  onOpenReport?: (data: {
    sourceColor: SourceColorConfiguration | ColorConfiguration
    actualBackground: HexModel
    lightForeground: HexModel
    darkForeground: HexModel
  }) => void
}

interface ShadeState {
  isMouseEnter: boolean
  isCopied: boolean
  chipMaxWidth: number | null
}

export default class Shade extends PureComponent<ShadeProps, ShadeState> {
  private cellRef: RefObject<HTMLDivElement> = createRef()

  static features = (
    planStatus: PlanStatus,
    config: ConfigContextType,
    service: Service,
    editor: Editor
  ) => ({
    PREVIEW_SHADE_HEX: new FeatureStatus({
      features: config.features,
      featureName: 'PREVIEW_SHADE_HEX',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
    REPORT: new FeatureStatus({
      features: config.features,
      featureName: 'REPORT',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
    PREVIEW_SCORES_WCAG_SCORE: new FeatureStatus({
      features: config.features,
      featureName: 'PREVIEW_SCORES_WCAG_SCORE',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
    PREVIEW_SCORES_APCA_SCORE: new FeatureStatus({
      features: config.features,
      featureName: 'PREVIEW_SCORES_APCA_SCORE',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
  })

  private get features() {
    return Shade.features(
      this.props.planStatus,
      this.props.config,
      this.props.service,
      this.props.editor
    )
  }

  constructor(props: ShadeProps) {
    super(props)
    this.state = {
      isMouseEnter: false,
      isCopied: false,
      chipMaxWidth: null,
    }
  }

  // Handlers
  onCellMouseEnter = () => {
    const cell = this.cellRef.current
    const canEnrich =
      !this.props.isCompact && !this.features.REPORT.isBlocked() && cell
    if (!canEnrich) return this.setState({ isMouseEnter: true })

    const style = window.getComputedStyle(cell)
    const chipMaxWidth =
      cell.clientWidth -
      parseFloat(style.paddingLeft) -
      parseFloat(style.paddingRight)

    this.setState({ isMouseEnter: true, chipMaxWidth })
  }

  onCellMouseLeave = () =>
    this.setState({ isMouseEnter: false, chipMaxWidth: null })

  recommendationHandler = (
    recommendation:
      | 'UNKNOWN'
      | 'AVOID'
      | 'NON_TEXT'
      | 'SPOT_TEXT'
      | 'HEADLINES'
      | 'BODY_TEXT'
      | 'CONTENT_TEXT'
      | 'FLUENT_TEXT'
  ): string => {
    const actions: { [key: string]: () => string } = {
      AVOID: () => this.props.t('paletteProperties.avoid'),
      NON_TEXT: () => this.props.t('paletteProperties.nonText'),
      SPOT_TEXT: () => this.props.t('paletteProperties.spotText'),
      HEADLINES: () => this.props.t('paletteProperties.headlines'),
      BODY_TEXT: () => this.props.t('paletteProperties.bodyText'),
      CONTENT_TEXT: () => this.props.t('paletteProperties.contentText'),
      FLUENT_TEXT: () => this.props.t('paletteProperties.fluentText'),
    }

    return (
      actions[recommendation]?.() ?? this.props.t('paletteProperties.unknown')
    )
  }

  private get creditTracking(): CreditTracking {
    return {
      isMixpanelEnabled: this.props.config.env.isMixpanelEnabled,
      userSessionId: this.props.userSession.userId,
      userIdentityId: this.props.userIdentity.id,
      planStatus: this.props.planStatus,
      consent:
        this.props.userConsent.find((consent) => consent.id === 'mixpanel')
          ?.isConsented ?? false,
    }
  }

  // Direct Actions
  onCopyHex = (shouldNotify = false) => {
    if (!this.props.color) return

    const cost = computeMeteredCost(
      this.props.config.plan.meters.previewHexCopy,
      {
        color: 1,
      }
    )
    const shouldCharge = areCreditsAppliedTo(
      this.props.config,
      this.props.planStatus
    )

    if (
      shouldCharge &&
      isCreditsExhausted(
        this.props.config,
        this.props.planStatus,
        $creditsCount.get(),
        cost
      )
    )
      return this.requestHexUpgrade()

    try {
      const textarea = document.createElement('textarea')
      textarea.value = this.props.color

      textarea.style.position = 'absolute'
      textarea.style.left = '-9999px'
      textarea.style.top = '0'
      textarea.setAttribute('readonly', '')

      document.body.appendChild(textarea)

      textarea.select()

      document.execCommand('copy')
      document.body.removeChild(textarea)

      this.setState({ isCopied: true })
      setTimeout(() => {
        this.setState({ isCopied: false })
      }, 2000)

      if (shouldNotify)
        sendPluginMessage(
          {
            pluginMessage: {
              type: 'POST_MESSAGE',
              data: {
                type: 'INFO',
                message: this.props.t('info.copiedHex', {
                  hex: this.props.color.toUpperCase(),
                }),
              },
            },
          },
          '*'
        )

      trackPreviewManagementEvent(
        this.props.config.env.isMixpanelEnabled,
        this.props.userSession.userId,
        this.props.userIdentity.id,
        this.props.planStatus,
        this.props.userConsent.find((consent) => consent.id === 'mixpanel')
          ?.isConsented ?? false,
        {
          feature: 'COPY_COLOR_HEX',
        }
      )

      if (shouldCharge)
        chargeCredits(cost, 'COPY_COLOR_HEX', this.creditTracking)
    } catch (error) {
      console.error(error)
      sendPluginMessage(
        {
          pluginMessage: {
            type: 'POST_MESSAGE',
            data: {
              type: 'WARNING',
              message: this.props.t('warning.uncopiedCode'),
            },
          },
        },
        '*'
      )
    }
  }

  requestHexUpgrade = () => {
    const isTrial =
      this.props.config.plan.isTrialEnabled &&
      this.props.trialStatus !== 'EXPIRED'

    sendPluginMessage(
      {
        pluginMessage: isTrial
          ? { type: 'GET_TRIAL' }
          : { type: 'GET_PRO', data: { origin: 'PREVIEW_SHADE_HEX' } },
      },
      '*'
    )
  }

  onCompactCopy = (e: Event) => {
    if ((e.target as HTMLElement).closest('.preview__cell__actions')) return
    if (this.features.PREVIEW_SHADE_HEX.isBlocked())
      return this.requestHexUpgrade()
    this.onCopyHex(true)
  }

  onCompactKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    this.onCompactCopy(e)
  }

  // Templates
  hoverLabel = (raw: string, friendly: string, isMouseEnter: boolean) =>
    isMouseEnter && !this.features.REPORT.isBlocked() ? friendly : raw

  wcagScoreTag = ({
    color,
    score,
    friendlyScore,
    isMouseEnter,
  }: {
    color: HexModel
    score: number
    friendlyScore: string
    isMouseEnter: boolean
  }) => (
    <Feature
      isActive={Shade.features(
        this.props.planStatus,
        this.props.config,
        this.props.service,
        this.props.editor
      ).PREVIEW_SCORES_WCAG_SCORE.isActive()}
    >
      <Chip
        state="ON_BACKGROUND"
        leftSlot={
          <ColorChip
            color={color}
            width="var(--scale-pos-xxsmall)"
            height="var(--scale-pos-xxsmall)"
            isRounded
          />
        }
        rightSlot={
          <span
            style={{
              fontSize: '10px',
            }}
          >
            {score <= 4.5 ? this.props.t('fail') : this.props.t('pass')}
          </span>
        }
      >
        {this.hoverLabel(
          `${score.toFixed(2)} : 1`,
          friendlyScore,
          isMouseEnter
        )}
      </Chip>
    </Feature>
  )

  apcaScoreTag = ({
    color,
    score,
    friendlyScore,
    isMouseEnter,
  }: {
    color: HexModel
    score: number
    friendlyScore: string
    isMouseEnter: boolean
  }) => (
    <Feature
      isActive={Shade.features(
        this.props.planStatus,
        this.props.config,
        this.props.service,
        this.props.editor
      ).PREVIEW_SCORES_APCA_SCORE.isActive()}
    >
      <Chip
        state="ON_BACKGROUND"
        leftSlot={
          <ColorChip
            color={color}
            width="var(--scale-pos-xxsmall)"
            height="var(--scale-pos-xxsmall)"
            isRounded
          />
        }
        rightSlot={
          <span
            style={{
              fontSize: '10px',
            }}
          >
            {score <= 45 ? this.props.t('fail') : this.props.t('pass')}
          </span>
        }
      >
        {this.hoverLabel(`Lc ${score.toFixed(1)}`, friendlyScore, isMouseEnter)}
      </Chip>
    </Feature>
  )

  compactSign = (passes: Array<boolean>) => {
    if (passes.every((pass) => pass)) return this.props.t('pass')
    if (passes.every((pass) => !pass)) return this.props.t('fail')
    return (
      <Icon
        type="PICTO"
        iconName="warning"
        customClassName="preview__cell__sign"
      />
    )
  }

  compactScoresChip = ({
    lightForeground,
    darkForeground,
    light,
    dark,
  }: {
    lightForeground: HexModel
    darkForeground: HexModel
    light: Array<boolean>
    dark: Array<boolean>
  }) => (
    <>
      {[
        { color: lightForeground, passes: light },
        { color: darkForeground, passes: dark },
      ].map((foreground, index) => (
        <Chip
          key={index}
          state="ON_BACKGROUND"
        >
          <span className="preview__cell__chip">
            <ColorChip
              color={foreground.color}
              width="var(--scale-pos-xxsmall)"
              height="var(--scale-pos-xxsmall)"
              isRounded
            />
            {this.compactSign(foreground.passes)}
          </span>
        </Chip>
      ))}
    </>
  )

  lockColorTag = () => {
    return (
      <Chip
        state="ON_BACKGROUND"
        leftSlot={
          <div
            style={{
              width: 'var(--scale-pos-xxsmall)',
              height: 'var(--scale-pos-xxsmall)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              '--icon-picto-color': 'black',
              '--icon-width': 'var(--scale-pos-xsmall)',
              '--icon-height': 'var(--scale-pos-xsmall)',
            }}
          >
            <Icon
              type="PICTO"
              iconName="lock-on"
            />
          </div>
        }
      >
        {!this.props.isCompact && this.props.t('preview.lock.tag')}
      </Chip>
    )
  }

  closestColorTag = () => {
    return (
      <Chip
        state="ON_BACKGROUND"
        leftSlot={
          <div
            style={{
              width: 'var(--scale-pos-xxsmall)',
              height: 'var(--scale-pos-xxsmall)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              '--icon-picto-color': 'black',
              '--icon-width': 'var(--scale-pos-xsmall)',
              '--icon-height': 'var(--scale-pos-xsmall)',
            }}
          >
            <Icon
              type="PICTO"
              iconName="resize-to-fit"
            />
          </div>
        }
      >
        {!this.props.isCompact && this.props.t('preview.closest.tag')}
      </Chip>
    )
  }

  // Render
  render() {
    const minDistanceIndex = this.props.minDistanceIndex
    const distance: number = chroma.distance(
      chroma([
        this.props.sourceColor.rgb.r * 255,
        this.props.sourceColor.rgb.g * 255,
        this.props.sourceColor.rgb.b * 255,
      ]).hex(),
      this.props.color,
      'rgb'
    )

    const filters = this.props.scoreFilters
    const isWCAGFilterActive =
      filters.lightWCAG !== 'ALL' || filters.darkWCAG !== 'ALL'
    const isAPCAFilterActive =
      filters.lightAPCA !== 'ALL' || filters.darkAPCA !== 'ALL'

    const isCompact = this.props.isCompact
    const canCopyOnClick =
      isCompact && this.features.PREVIEW_SHADE_HEX.isActive()

    const shouldCalculateWCAG =
      this.props.isWCAGDisplayed ||
      this.props.isWCAGIntervalDisplayed ||
      isWCAGFilterActive
    const shouldCalculateAPCA =
      this.props.isAPCADisplayed ||
      this.props.isAPCAIntervalDisplayed ||
      isAPCAFilterActive

    const {
      background,
      lightForeground,
      darkForeground,
      lightWCAG: lightWCAGScore,
      darkWCAG: darkWCAGScore,
      lightAPCA: lightAPCAScore,
      darkAPCA: darkAPCAScore,
      lightWCAGFriendly: lightWCAGFriendlyScore,
      darkWCAGFriendly: darkWCAGFriendlyScore,
      lightRecommendedUsage,
      darkRecommendedUsage,
    } = resolveShadeContrast({
      sourceColor: this.props.sourceColor,
      scaledColor: this.props.color,
      index: this.props.index,
      minDistanceIndex,
      areSourceColorsLocked: this.props.areSourceColorsLocked,
      visionSimulationMode: this.props.visionSimulationMode,
      textColorsTheme: this.props.textColorsTheme,
      shouldCalculateWCAG,
      shouldCalculateAPCA,
    })

    let isOutOfResults = false
    if (isWCAGFilterActive || isAPCAFilterActive) {
      const lightWCAGPass = lightWCAGScore > 4.5
      const darkWCAGPass = darkWCAGScore > 4.5
      const lightAPCAPass = lightAPCAScore > 45
      const darkAPCAPass = darkAPCAScore > 45

      const activeMatches: boolean[] = []

      if (filters.lightWCAG !== 'ALL') {
        const match =
          (filters.lightWCAG === 'PASS' && lightWCAGPass) ||
          (filters.lightWCAG === 'FAIL' && !lightWCAGPass)
        activeMatches.push(match)
      }

      if (filters.lightAPCA !== 'ALL') {
        const match =
          (filters.lightAPCA === 'PASS' && lightAPCAPass) ||
          (filters.lightAPCA === 'FAIL' && !lightAPCAPass)
        activeMatches.push(match)
      }

      if (filters.darkWCAG !== 'ALL') {
        const match =
          (filters.darkWCAG === 'PASS' && darkWCAGPass) ||
          (filters.darkWCAG === 'FAIL' && !darkWCAGPass)
        activeMatches.push(match)
      }

      if (filters.darkAPCA !== 'ALL') {
        const match =
          (filters.darkAPCA === 'PASS' && darkAPCAPass) ||
          (filters.darkAPCA === 'FAIL' && !darkAPCAPass)
        activeMatches.push(match)
      }

      isOutOfResults = activeMatches.length > 0 && !activeMatches.some((m) => m)
    }

    const compactStandards: Array<{
      label: string
      light: { pass: boolean; value: string }
      dark: { pass: boolean; value: string }
    }> = []
    if (isCompact) {
      if (
        this.props.isWCAGDisplayed &&
        this.features.PREVIEW_SCORES_WCAG_SCORE.isActive()
      )
        compactStandards.push({
          label: this.props.t('preview.score.wcag'),
          light: {
            pass: lightWCAGScore > 4.5,
            value: `${lightWCAGScore.toFixed(2)} : 1`,
          },
          dark: {
            pass: darkWCAGScore > 4.5,
            value: `${darkWCAGScore.toFixed(2)} : 1`,
          },
        })
      if (
        this.props.isAPCADisplayed &&
        this.features.PREVIEW_SCORES_APCA_SCORE.isActive()
      )
        compactStandards.push({
          label: this.props.t('preview.score.apca'),
          light: {
            pass: lightAPCAScore > 45,
            value: `Lc ${lightAPCAScore.toFixed(1)}`,
          },
          dark: {
            pass: darkAPCAScore > 45,
            value: `Lc ${darkAPCAScore.toFixed(1)}`,
          },
        })
    }

    const tags = (
      <>
        {this.props.index === minDistanceIndex &&
          this.props.areSourceColorsLocked &&
          !(
            'alpha' in this.props.sourceColor &&
            this.props.sourceColor.alpha.isEnabled
          ) && <this.lockColorTag />}
        {distance < 4 && !this.props.areSourceColorsLocked && (
          <this.closestColorTag />
        )}
      </>
    )

    return (
      <div
        className={doClassnames([
          'preview__cell',
          !isCompact &&
            (this.props.isAPCADisplayed || this.props.isWCAGDisplayed) &&
            'preview__cell--medium',
          !isCompact &&
            this.props.isAPCADisplayed &&
            this.props.isWCAGDisplayed &&
            'preview__cell--large',
          this.props.isSelected && 'preview__cell--selected',
          canCopyOnClick && 'preview__cell--copyable',
        ])}
        ref={this.cellRef}
        {...(canCopyOnClick && {
          role: 'button',
          tabIndex: 0,
          'aria-label': this.props.t('preview.actions.copyHex'),
          onClick: this.onCompactCopy,
          onKeyDown: this.onCompactKeyDown,
        })}
        data-shade-key={`${this.props.colorIndex}-${this.props.index}`}
        style={{
          backgroundColor: background,
          ...(this.state.chipMaxWidth !== null && {
            '--preview-cell-chip-max-width': `${this.state.chipMaxWidth}px`,
          }),
        }}
        onMouseEnter={this.onCellMouseEnter}
        onMouseLeave={this.onCellMouseLeave}
      >
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: '#CCC',
            opacity: 0.8,
            pointerEvents: 'none',
            visibility: isOutOfResults ? 'visible' : 'hidden',
            zIndex: 2,
          }}
        />
        {isCompact ? (
          compactStandards.length > 0 && (
            <this.compactScoresChip
              lightForeground={lightForeground}
              darkForeground={darkForeground}
              light={compactStandards.map((standard) => standard.light.pass)}
              dark={compactStandards.map((standard) => standard.dark.pass)}
            />
          )
        ) : (
          <>
            {this.props.isWCAGDisplayed && (
              <this.wcagScoreTag
                color={lightForeground}
                score={lightWCAGScore}
                friendlyScore={lightWCAGFriendlyScore}
                isMouseEnter={this.state.isMouseEnter}
              />
            )}
            {this.props.isAPCADisplayed && (
              <this.apcaScoreTag
                color={lightForeground}
                score={lightAPCAScore}
                friendlyScore={this.recommendationHandler(
                  lightRecommendedUsage
                )}
                isMouseEnter={this.state.isMouseEnter}
              />
            )}
            {this.props.isWCAGDisplayed && (
              <this.wcagScoreTag
                color={darkForeground}
                score={darkWCAGScore}
                friendlyScore={darkWCAGFriendlyScore}
                isMouseEnter={this.state.isMouseEnter}
              />
            )}
            {this.props.isAPCADisplayed && (
              <this.apcaScoreTag
                color={darkForeground}
                score={darkAPCAScore}
                friendlyScore={this.recommendationHandler(darkRecommendedUsage)}
                isMouseEnter={this.state.isMouseEnter}
              />
            )}
          </>
        )}
        {isCompact ? (
          <div className="preview__cell__tags--floating">{tags}</div>
        ) : (
          tags
        )}
        {isCompact &&
          this.state.isMouseEnter &&
          (compactStandards.length > 0 || canCopyOnClick) && (
            <Tooltip
              type="SINGLE_LINE"
              pin="BOTTOM"
              anchor={this.cellRef}
            >
              <div className="preview__cell__tooltip">
                {compactStandards.flatMap((standard) =>
                  [
                    { ...standard.light, color: lightForeground },
                    { ...standard.dark, color: darkForeground },
                  ].map((score, index) => (
                    <span
                      key={`${standard.label}-${index}`}
                      className="preview__cell__tooltip__score"
                    >
                      <ColorChip
                        color={score.color}
                        width="var(--scale-pos-xxsmall)"
                        height="var(--scale-pos-xxsmall)"
                        isRounded
                      />
                      <span>{score.value}</span>
                      <span>
                        {score.pass
                          ? this.props.t('pass')
                          : this.props.t('fail')}
                      </span>
                    </span>
                  ))
                )}
                {canCopyOnClick && (
                  <span className="preview__cell__tooltip__hint">
                    {this.props.t('preview.actions.copyHexOnClick')}
                    {this.features.PREVIEW_SHADE_HEX.isBlocked() && (
                      <Chip>Pro</Chip>
                    )}
                  </span>
                )}
              </div>
            </Tooltip>
          )}
        {(this.state.isMouseEnter || this.props.isSelected) && (
          <div
            className={doClassnames([
              'preview__cell__actions',
              this.props.isCompact
                ? layouts['stackbar--medium']
                : layouts['snackbar--medium'],
            ])}
          >
            <Feature
              isActive={
                this.features.PREVIEW_SHADE_HEX.isActive() && !isCompact
              }
            >
              <Button
                type="icon"
                icon={this.state.isCopied ? 'check' : 'copy'}
                size="small"
                helper={{
                  label: this.props.t('preview.actions.copyHex'),
                  pin: 'TOP',
                }}
                isBlocked={this.features.PREVIEW_SHADE_HEX.isBlocked()}
                isNew={this.features.PREVIEW_SHADE_HEX.isNew()}
                onBlock={this.requestHexUpgrade}
                action={() => this.onCopyHex()}
              />
            </Feature>
            <Feature
              isActive={
                this.features.REPORT.isActive() && this.props.mode === 'INSPECT'
              }
            >
              <Button
                type="icon"
                icon={this.props.isSelected ? 'visible' : 'info'}
                size="small"
                helper={{
                  label: this.props.t('preview.actions.showDetails'),
                  pin: 'TOP',
                }}
                action={() =>
                  this.props.onOpenReport?.({
                    sourceColor: this.props.sourceColor,
                    actualBackground: background,
                    lightForeground,
                    darkForeground,
                  })
                }
              />
            </Feature>
          </div>
        )}
      </div>
    )
  }
}
