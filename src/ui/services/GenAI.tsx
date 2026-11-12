import { uid } from 'uid'
import { PureComponent } from 'preact/compat'
import chroma from 'chroma-js'
import {
  makeDefaultShift,
  SourceColorConfiguration,
} from '@yelbolt/engine-ui-color-palette'
import { FeatureStatus } from '@unoff/utils'
import {
  Bar,
  Button,
  ColorItem,
  FormItem,
  Input,
  Layout,
  List,
  Section,
  SectionTitle,
} from '@unoff/ui'
import { SemanticMessage } from '@unoff/ui'
import { WithTranslationProps } from '../components/WithTranslation'
import { WithConfigProps } from '../components/WithConfig'
import PalettePreview from '../components/PalettePreview'
import Feature from '../components/Feature'
import { AppState } from '../App'
import setPreviewPalette from '../../utils/setPreviewPalette'
import { sendPluginMessage } from '../../utils/pluginMessage'
import {
  areCreditsAppliedTo,
  estimateAiUsage,
  isCreditsExhausted,
} from '../../utils/meteredActions'
import {
  computeMeteredCost,
  estimateMeteredCost,
} from '../../utils/computeMeteredCost'
import { chargeCredits, CreditTracking } from '../../utils/chargeCredits'
import { BaseProps, Editor, PlanStatus, Service } from '../../types/app'
import { $palette } from '../../stores/palette'
import {
  trackActionEvent,
  trackImportEvent,
} from '../../external/tracking/eventsTracker'
import { getMistral, MistralColorPalette } from '../../external/mistral'
import { ConfigContextType } from '../../config/ConfigContext'
import type { Dispatch } from 'preact/hooks'

interface GenAiProps extends BaseProps, WithConfigProps, WithTranslationProps {
  creditsCount: number
  localPalettesCount: number
  onChangeService: Dispatch<Partial<AppState>>
}

interface GenAiState {
  prompt: string
  isRequestProcessing: boolean
  isActionLoading?: boolean
  error: string | null
  generatedPalette: MistralColorPalette | null
  previewPrompt: string | null
}

export default class GenAi extends PureComponent<GenAiProps, GenAiState> {
  private palette = $palette

  static features = (
    planStatus: PlanStatus,
    config: ConfigContextType,
    service: Service,
    editor: Editor
  ) => ({
    GEN_REQUEST: new FeatureStatus({
      features: config.features,
      featureName: 'GEN_REQUEST',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
    CREATE_PALETTE: new FeatureStatus({
      features: config.features,
      featureName: 'CREATE_PALETTE',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
    LOCAL_PALETTES: new FeatureStatus({
      features: config.features,
      featureName: 'LOCAL_PALETTES',
      planStatus: planStatus,
      currentService: service,
      currentEditor: editor,
    }),
  })

  private get features() {
    return GenAi.features(
      this.props.planStatus,
      this.props.config,
      this.props.service,
      this.props.editor
    )
  }

  constructor(props: GenAiProps) {
    super(props)
    this.palette = $palette
    this.state = {
      prompt: '',
      isRequestProcessing: false,
      isActionLoading: false,
      error: null,
      generatedPalette: null,
      previewPrompt: null,
    }
  }

  getPrompts = () => {
    return {
      vibes: [
        {
          key: 'cyberpunk',
          label: this.props.t('genAi.form.presets.labels.cyberpunk'),
          prompt: this.props.t('genAi.form.presets.vibes.cyberpunk'),
        },
        {
          key: 'minimalist',
          label: this.props.t('genAi.form.presets.labels.minimalist'),
          prompt: this.props.t('genAi.form.presets.vibes.minimalist'),
        },
        {
          key: 'pastel',
          label: this.props.t('genAi.form.presets.labels.pastel'),
          prompt: this.props.t('genAi.form.presets.vibes.pastel'),
        },
        {
          key: 'corporate',
          label: this.props.t('genAi.form.presets.labels.corporate'),
          prompt: this.props.t('genAi.form.presets.vibes.corporate'),
        },
        {
          key: 'nature',
          label: this.props.t('genAi.form.presets.labels.nature'),
          prompt: this.props.t('genAi.form.presets.vibes.nature'),
        },
        {
          key: 'vintage',
          label: this.props.t('genAi.form.presets.labels.vintage'),
          prompt: this.props.t('genAi.form.presets.vibes.vintage'),
        },
      ],
      usecases: [
        {
          key: 'landing',
          label: this.props.t('genAi.form.presets.labels.landing'),
          prompt: this.props.t('genAi.form.presets.usecases.landing'),
        },
        {
          key: 'blog',
          label: this.props.t('genAi.form.presets.labels.blog'),
          prompt: this.props.t('genAi.form.presets.usecases.blog'),
        },
        {
          key: 'resume',
          label: this.props.t('genAi.form.presets.labels.resume'),
          prompt: this.props.t('genAi.form.presets.usecases.resume'),
        },
        {
          key: 'portfolio',
          label: this.props.t('genAi.form.presets.labels.portfolio'),
          prompt: this.props.t('genAi.form.presets.usecases.portfolio'),
        },
        {
          key: 'documentation',
          label: this.props.t('genAi.form.presets.labels.documentation'),
          prompt: this.props.t('genAi.form.presets.usecases.documentation'),
        },
        {
          key: 'ecommerce',
          label: this.props.t('genAi.form.presets.labels.ecommerce'),
          prompt: this.props.t('genAi.form.presets.usecases.ecommerce'),
        },
      ],
    }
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

  estimate = (): number =>
    estimateMeteredCost(
      this.props.config.plan.meters.aiColorsGenerate,
      estimateAiUsage(
        this.state.prompt.length,
        getMistral()?.getPromptOverhead() ?? 0
      )
    )

  // Handlers
  handlePromptChange = (e: Event) => {
    const target = e.target as HTMLInputElement
    this.setState({ prompt: target.value, previewPrompt: null })
  }

  handlePromptPreview = (prompt: string) => {
    this.setState({ previewPrompt: prompt })
  }

  handlePromptSelect = (prompt: string) => {
    this.setState({ prompt, previewPrompt: null })
  }

  handlePromptClearPreview = () => {
    this.setState({ previewPrompt: null })
  }

  generatePalette = async () => {
    const mistralClient = getMistral()

    if (!mistralClient) {
      this.setState({
        error: this.props.t('error.unavailableAi'),
      })
      return
    }

    this.setState({ isRequestProcessing: true, error: null })

    try {
      const { palette, usage } = await mistralClient.generateColorPalette(
        this.state.prompt
      )

      this.setState({ generatedPalette: palette, isRequestProcessing: false })

      const cost = computeMeteredCost(
        this.props.config.plan.meters.aiColorsGenerate,
        usage
      )
      const shouldCharge = areCreditsAppliedTo(
        this.props.config,
        this.props.planStatus
      )

      if (shouldCharge)
        chargeCredits(cost, 'AI_COLORS_GENERATE', this.creditTracking)
    } catch (error) {
      console.error(error)
      this.setState({
        error: this.props.t('error.unavailableAi'),
        isRequestProcessing: false,
      })
    }
  }

  convertMistralToSourceColors = (
    palette: MistralColorPalette
  ): Array<SourceColorConfiguration> => {
    const colors: Array<SourceColorConfiguration> = []

    const colorTypes = [
      {
        key: 'primary',
        name: palette.primary.name,
        displayKey: this.props.t('genAi.colorTypes.primary'),
      },
      {
        key: 'text',
        name: palette.text.name,
        displayKey: this.props.t('genAi.colorTypes.text'),
      },
      {
        key: 'success',
        name: palette.success.name,
        displayKey: this.props.t('genAi.colorTypes.success'),
      },
      {
        key: 'warning',
        name: palette.warning.name,
        displayKey: this.props.t('genAi.colorTypes.warning'),
      },
      {
        key: 'alert',
        name: palette.alert.name,
        displayKey: this.props.t('genAi.colorTypes.alert'),
      },
    ]

    colorTypes.forEach((colorType) => {
      const color = palette[colorType.key as keyof MistralColorPalette]
      colors.push({
        name: `${colorType.displayKey}${this.props.t('separator')}${color.name}`,
        rgb: {
          r: color.rgb.r / 255,
          g: color.rgb.g / 255,
          b: color.rgb.b / 255,
        },
        hue: {
          shift: makeDefaultShift('HUE'),
          isLocked: false,
        },
        chroma: {
          shift: makeDefaultShift('CHROMA'),
          isLocked: false,
        },
        source: 'AI',
        id: uid(),
        isRemovable: false,
      })
    })

    return colors
  }

  // Direct Actions
  onCreatePalette = (sourceColors: Array<SourceColorConfiguration>) => {
    this.setState({
      isActionLoading: true,
    })

    sendPluginMessage(
      {
        pluginMessage: {
          type: 'CREATE_PALETTE',
          data: {
            sourceColors: sourceColors,
            exchange: {
              ...this.palette.value,
            },
          },
        },
      },
      '*'
    )

    trackActionEvent(
      this.props.config.env.isMixpanelEnabled,
      this.props.userSession.userId,
      this.props.userIdentity.id,
      this.props.planStatus,
      this.props.userConsent.find((consent) => consent.id === 'mixpanel')
        ?.isConsented ?? false,
      {
        feature: 'CREATE_PALETTE',
        colors: sourceColors.length,
        stops: this.palette.value?.preset.stops.length,
      }
    )
  }

  onUsePalette = () => {
    if (!this.state.generatedPalette) return

    const sourceColors = this.convertMistralToSourceColors(
      this.state.generatedPalette
    )

    this.props.onChangeService({
      service: 'MANAGE',
    })
    this.onCreatePalette(sourceColors)

    trackImportEvent(
      this.props.config.env.isMixpanelEnabled,
      this.props.userSession.userId,
      this.props.userIdentity.id,
      this.props.planStatus,
      this.props.userConsent.find((consent) => consent.id === 'mixpanel')
        ?.isConsented ?? false,
      {
        feature: 'GENERATE_AI_COLORS',
      }
    )
  }

  // Templates
  PromptButtons = () => {
    const prompts = this.getPrompts()
    const allPrompts = [...prompts.vibes, ...prompts.usecases]

    return (
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 'var(--scale-pos-xxsmall)',
          padding: 'var(--scale-pos-xxxsmall) var(--scale-null)',
        }}
      >
        {allPrompts.map((item) => (
          <Button
            key={item.key}
            type="secondary"
            label={item.label}
            action={() => this.handlePromptSelect(item.prompt)}
          />
        ))}
      </div>
    )
  }

  ColorPreview = () => {
    const colors = [
      {
        ...this.state.generatedPalette?.primary,
        type: this.props.t('genAi.colorTypes.primary'),
      },
      {
        ...this.state.generatedPalette?.text,
        type: this.props.t('genAi.colorTypes.text'),
      },
      {
        ...this.state.generatedPalette?.success,
        type: this.props.t('genAi.colorTypes.success'),
      },
      {
        ...this.state.generatedPalette?.warning,
        type: this.props.t('genAi.colorTypes.warning'),
      },
      {
        ...this.state.generatedPalette?.alert,
        type: this.props.t('genAi.colorTypes.alert'),
      },
    ]

    return (
      <>
        <Bar
          leftPartSlot={
            <SectionTitle
              indicator="5"
              label={this.props.t('genAi.title')}
            />
          }
          rightPartSlot={
            <Feature isActive={this.features.CREATE_PALETTE.isActive()}>
              <Button
                type="secondary"
                icon="plus"
                label={this.props.t('genAi.actions.newPalette')}
                helper={{
                  label: this.features.LOCAL_PALETTES.isReached(
                    this.props.localPalettesCount
                  )
                    ? this.props.t('info.maxNumberOfLocalPalettes', {
                        count: (
                          this.features.LOCAL_PALETTES.limit ?? 3
                        ).toString(),
                      })
                    : this.props.t('genAi.actions.addColors'),
                  type: 'MULTI_LINE',
                }}
                isDisabled={!this.state.generatedPalette}
                isBlocked={this.features.LOCAL_PALETTES.isReached(
                  this.props.localPalettesCount
                )}
                isNew={this.features.CREATE_PALETTE.isNew()}
                onBlock={() => {
                  const isTrial =
                    this.props.config.plan.isTrialEnabled &&
                    this.props.trialStatus !== 'EXPIRED'
                  sendPluginMessage(
                    {
                      pluginMessage: isTrial
                        ? { type: 'GET_TRIAL' }
                        : {
                            type: 'GET_PRO',
                            data: { origin: 'LOCAL_PALETTES' },
                          },
                    },
                    '*'
                  )
                }}
                action={this.onUsePalette}
              />
            </Feature>
          }
          clip={['LEFT']}
          border={['BOTTOM']}
        />
        {!this.state.generatedPalette ? (
          <List
            isMessage
            isFullHeight
            isFullWidth
          >
            <SemanticMessage
              type="NEUTRAL"
              message={this.props.t('genAi.emptyMessage')}
            />
          </List>
        ) : (
          <>
            <div
              style={{
                padding: 'var(--scale-pos-xxsmall) var(--scale-pos-xsmall)',
              }}
            >
              <PalettePreview
                colors={setPreviewPalette(
                  this.convertMistralToSourceColors(
                    this.state.generatedPalette
                  ),
                  this.palette.get()
                )}
              />
            </div>
            <List
              isTopBorderEnabled
              isFullHeight
              isFullWidth
            >
              {colors.map((color, index) => {
                return (
                  <ColorItem
                    key={index}
                    name={color.name ?? 'Color'}
                    hex={chroma(
                      color.rgb?.r ?? 0,
                      color.rgb?.g ?? 0,
                      color.rgb?.b ?? 0
                    )
                      .hex()
                      .toUpperCase()}
                    id={`color-${index}`}
                  />
                )
              })}
            </List>
          </>
        )}
      </>
    )
  }

  // Render
  render() {
    const mistralClient = getMistral()

    return (
      <Layout
        id="gen-ai"
        column={[
          {
            node: (
              <Feature isActive={this.features.GEN_REQUEST.isActive()}>
                <Section
                  body={[
                    ...(this.state.error
                      ? [
                          {
                            node: (
                              <FormItem>
                                <div
                                  style={{
                                    padding:
                                      'var(--scale-pos-xxxsmall) var(--scale-null)',
                                  }}
                                >
                                  <SemanticMessage
                                    type="ERROR"
                                    message={this.state.error}
                                  />
                                </div>
                              </FormItem>
                            ),
                          },
                        ]
                      : []),
                    {
                      node: (
                        <FormItem id="ai-prompt">
                          <Input
                            id="ai-prompt"
                            type="LONG_TEXT"
                            placeholder={
                              this.state.previewPrompt ||
                              this.props.t('genAi.form.prompt.placeholder')
                            }
                            value={this.state.prompt}
                            isGrowing
                            isAutoFocus
                            onChange={this.handlePromptChange}
                            onValid={(e) => {
                              if (
                                (e.key === 'Enter' && e.ctrlKey) ||
                                (e.key === 'Enter' && e.metaKey)
                              )
                                if (
                                  mistralClient &&
                                  this.state.prompt.trim() !== ''
                                )
                                  this.generatePalette()
                            }}
                          />
                        </FormItem>
                      ),
                    },
                    {
                      node: (
                        <FormItem>
                          <this.PromptButtons />
                        </FormItem>
                      ),
                    },
                    {
                      node: (
                        <FormItem>
                          <Button
                            type="primary"
                            label={this.props.t('genAi.actions.generate')}
                            helper={
                              areCreditsAppliedTo(
                                this.props.config,
                                this.props.planStatus
                              )
                                ? {
                                    label: this.props.t('credits.estimate', {
                                      cost: this.estimate(),
                                    }),
                                  }
                                : undefined
                            }
                            isLoading={this.state.isRequestProcessing}
                            isDisabled={
                              !this.state.prompt.trim() || !mistralClient
                            }
                            isBlocked={
                              this.features.GEN_REQUEST.isBlocked() ||
                              isCreditsExhausted(
                                this.props.config,
                                this.props.planStatus,
                                this.props.creditsCount,
                                this.estimate()
                              )
                            }
                            onBlock={() => {
                              const isTrial =
                                this.props.config.plan.isTrialEnabled &&
                                this.props.trialStatus !== 'EXPIRED'
                              sendPluginMessage(
                                {
                                  pluginMessage: isTrial
                                    ? { type: 'GET_TRIAL' }
                                    : {
                                        type: 'GET_PRO',
                                        data: { origin: 'GEN_REQUEST' },
                                      },
                                },
                                '*'
                              )
                            }}
                            action={this.generatePalette}
                          />
                        </FormItem>
                      ),
                    },
                  ]}
                />
              </Feature>
            ),
            typeModifier: 'LIST',
          },
          {
            node: <this.ColorPreview />,
            typeModifier: 'BLANK',
          },
        ]}
        isFullHeight
        isFullWidth
        shouldReflow
      />
    )
  }
}
