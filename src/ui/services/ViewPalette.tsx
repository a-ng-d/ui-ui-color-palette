import { PureComponent } from 'preact/compat'
import {
  ColorConfiguration,
  ThemeConfiguration,
} from '@yelbolt/engine-ui-color-palette'
import { doClassnames } from '@unoff/utils'
import {
  Bar,
  Button,
  DropdownOption,
  Icon,
  Layout,
  layouts,
  SemanticMessage,
  texts,
} from '@unoff/ui'
import Preview from '../modules/Preview'
import { WithTranslationProps } from '../components/WithTranslation'
import { WithConfigProps } from '../components/WithConfig'
import { getWorkingThemes } from '../../utils/workingThemes'
import { PaletteSnapshot, toPaletteStore } from '../../utils/toPaletteStore'
import { sendPluginMessage } from '../../utils/pluginMessage'
import { resolveIsCompact, resolveIsMobile } from '../../utils/isCompact'
import { BaseProps } from '../../types/app'
import { $palette, $themes } from '../../stores/palette'

export type ViewPaletteStatus = 'LOADING' | 'READY' | 'UNAVAILABLE'

interface ViewPaletteProps extends WithConfigProps, WithTranslationProps {
  status: ViewPaletteStatus
  palette?: PaletteSnapshot
}

interface ViewPaletteState {
  documentWidth: number
  palette: ReturnType<typeof $palette.get>
  themes: Array<ThemeConfiguration>
}

export default class ViewPalette extends PureComponent<
  ViewPaletteProps,
  ViewPaletteState
> {
  private unsubscribe: Array<() => void> = []

  constructor(props: ViewPaletteProps) {
    super(props)
    this.state = {
      documentWidth: 1280,
      palette: $palette.get(),
      themes: $themes.get(),
    }
  }

  // Lifecycle
  componentDidMount = () => {
    this.unsubscribe = [
      $palette.subscribe((palette) =>
        this.setState({ palette: { ...palette } })
      ),
      $themes.subscribe((themes) => this.setState({ themes: [...themes] })),
    ]
    window.addEventListener('resize', this.onResize)
    this.onResize()
    this.loadPalette()
  }

  componentDidUpdate = (previousProps: ViewPaletteProps) => {
    if (previousProps.palette !== this.props.palette) this.loadPalette()
  }

  componentWillUnmount = () => {
    this.unsubscribe.forEach((unsubscribe) => unsubscribe())
    window.removeEventListener('resize', this.onResize)
  }

  // Handlers
  onResize = () =>
    this.setState({ documentWidth: document.documentElement.clientWidth })

  loadPalette = () => {
    const { status, palette } = this.props
    if (status !== 'READY' || !palette) return

    $palette.set(toPaletteStore(palette))
    $themes.set(palette.themes)
  }

  switchTheme = (themeId: string) => {
    const themes = this.state.themes.map((theme) => ({
      ...theme,
      isEnabled: theme.id === themeId,
    }))
    const active = themes.find((theme) => theme.isEnabled)
    if (!active) return

    $palette.setKey('scale', active.scale)
    $palette.setKey(
      'visionSimulationMode',
      active.visionSimulationMode ?? 'NONE'
    )
    $palette.setKey(
      'textColorsTheme',
      active.textColorsTheme ?? { lightColor: '#000000', darkColor: '#FFFFFF' }
    )
    $themes.set(themes)
  }

  onCreateFromPalette = () =>
    sendPluginMessage(
      {
        pluginMessage: {
          type: 'CREATE_FROM_PALETTE',
          data: this.props.palette,
        },
      },
      '*'
    )

  onOpenWebsite = () =>
    sendPluginMessage(
      {
        pluginMessage: {
          type: 'OPEN_IN_BROWSER',
          data: { url: this.props.config.urls.uicpUrl },
        },
      },
      '*'
    )

  // Direct Actions
  themeOptions = (): Array<DropdownOption> =>
    getWorkingThemes(this.state.themes).map(
      (theme) =>
        ({
          label:
            theme.type === 'default theme'
              ? this.props.t('themes.switchTheme.defaultTheme')
              : theme.name,
          value: theme.id,
          feature: 'SWITCH_THEME',
          type: 'OPTION',
          action: (e: Event) =>
            this.switchTheme((e.target as HTMLElement).dataset.value ?? ''),
        }) as DropdownOption
    )

  // An anonymous visitor: free plan, no session, no consent given
  baseProps = (): BaseProps => ({
    service: 'MANAGE',
    userIdentity: { id: '', fullName: '', avatar: '' },
    userSession: {
      connectionStatus: 'UNCONNECTED',
      userId: '',
      userFullName: '',
      userAvatar: '',
    },
    userConsent: [],
    planStatus: 'UNPAID',
    trialStatus: 'UNUSED',
    trialRemainingTime: 0,
    creditsCount: 0,
    creditsRenewalDate: 0,
    editor: this.props.config.env.editor,
    documentWidth: this.state.documentWidth,
    isCompact: resolveIsCompact(this.state.documentWidth),
    isMobile: resolveIsMobile(this.state.documentWidth),
  })

  // Templates
  Header = () => {
    const creator = this.props.palette?.meta.creatorIdentity?.creatorFullName

    return (
      <Bar
        leftPartSlot={
          <div className={layouts['snackbar--tight']}>
            <span
              className={doClassnames([texts.type, texts['type--truncated']])}
            >
              {this.state.palette.name || this.props.t('name')}
            </span>
            {creator && (
              <span
                className={doClassnames([
                  texts.type,
                  texts['type--secondary'],
                  texts['type--truncated'],
                ])}
              >
                {creator}
              </span>
            )}
          </div>
        }
        rightPartSlot={
          <div
            className={doClassnames([
              layouts['snackbar--medium'],
              layouts['snackbar--right'],
            ])}
          >
            <Button
              type="tertiary"
              label={this.props.t('view.madeWith')}
              action={this.onOpenWebsite}
            />
            <Button
              type="primary"
              label={this.props.t('view.createFromPalette')}
              action={this.onCreateFromPalette}
            />
          </div>
        }
        border={['BOTTOM']}
      />
    )
  }

  // Render
  render() {
    const { status, palette } = this.props

    if (status === 'UNAVAILABLE')
      return (
        <div className={layouts.centered}>
          <SemanticMessage
            type="WARNING"
            message={this.props.t('view.unavailable')}
          />
        </div>
      )

    if (status === 'LOADING' || this.state.palette.id !== palette?.meta.id)
      return (
        <div className={layouts.centered}>
          <Icon
            type="PICTO"
            iconName="spinner"
          />
        </div>
      )

    const { palette: current, themes } = this.state

    return (
      <>
        <this.Header />
        <Layout
          id="view-palette"
          column={[
            {
              node: (
                <Preview
                  {...this.baseProps()}
                  config={this.props.config}
                  t={this.props.t}
                  mode="INSPECT"
                  id={current.id as string}
                  colors={current.colors as Array<ColorConfiguration>}
                  preset={current.preset}
                  scale={current.scale}
                  shift={current.shift}
                  areSourceColorsLocked={current.areSourceColorsLocked}
                  themes={themes}
                  colorSpace={current.colorSpace}
                  visionSimulationMode={current.visionSimulationMode}
                  algorithmVersion={current.algorithmVersion}
                  textColorsTheme={current.textColorsTheme}
                  themeOptions={this.themeOptions()}
                />
              ),
              typeModifier: 'BLANK',
            },
          ]}
          isFullHeight
          isFullWidth
        />
      </>
    )
  }
}
