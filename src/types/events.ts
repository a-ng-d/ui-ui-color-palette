import {
  ColorSpaceConfiguration,
  EasingConfiguration,
  ShiftCurve,
} from '@yelbolt/engine-ui-color-palette'
import { Language } from './translations'

export interface TrialEvent {
  date: number
  trialTime: number
}

export interface PublicationEvent {
  feature:
    | 'PUBLISH_PALETTE'
    | 'UNPUBLISH_PALETTE'
    | 'PUSH_PALETTE'
    | 'PULL_PALETTE'
    | 'REUSE_PALETTE'
    | 'SYNC_PALETTE'
    | 'REVERT_PALETTE'
    | 'DETACH_PALETTE'
    | 'ADD_PALETTE'
    | 'SHARE_PALETTE'
    | 'SEE_PALETTE'
    | 'STAR_PALETTE'
  type?: 'ORG' | 'COMMUNITY' | 'SELF' | 'STARRED' | 'UNKNOWN'
}

export interface ImportEvent {
  feature:
    | 'IMPORT_COOLORS'
    | 'IMPORT_REALTIME_COLORS'
    | 'IMPORT_COLOUR_LOVERS'
    | 'EXTRACT_DOMINANT_COLORS'
    | 'CREATE_COLOR_HARMONY'
    | 'GENERATE_AI_COLORS'
}

export interface ScaleEvent {
  feature:
    | 'SWITCH_CUSTOM'
    | 'SWITCH_CUSTOM_1_10'
    | 'SWITCH_CUSTOM_10_100'
    | 'SWITCH_CUSTOM_100_1000'
    | 'SWITCH_MATERIAL'
    | 'SWITCH_MATERIAL_3'
    | 'SWITCH_TAILWIND'
    | 'SWITCH_ANT'
    | 'SWITCH_BOOTSTRAP'
    | 'SWITCH_RADIX'
    | 'SWITCH_UNTITLED_UI'
    | 'SWITCH_OPEN_COLOR'
    | 'SWITCH_ADS'
    | 'SWITCH_ADS_NEUTRAL'
    | 'SWITCH_SPECTRUM'
    | 'SWITCH_SPECTRUM_NEUTRAL'
    | 'SWITCH_SPECTRUM_2'
    | 'SWITCH_SPECTRUM_2_NEUTRAL'
    | 'SWITCH_CARBON'
    | 'SWITCH_BASE'
    | 'SWITCH_POLARIS'
    | 'SWITCH_FLUENT'
    | 'OPEN_KEYBOARD_SHORTCUTS'
    | EasingConfiguration
    | 'APPLY_EASING'
    | 'REVERSE_STOPS'
    | 'RESET_SCALE'
    | `SET_HUE_CURVE_${ShiftCurve}`
    | `SET_CHROMA_CURVE_${ShiftCurve}`
}

export interface PreviewEvent {
  feature:
    | 'LOCK_SOURCE_COLORS'
    | 'UPDATE_COLOR_SPACE'
    | 'UPDATE_VISION_SIMULATION_MODE'
    | 'DISPLAY_WCAG_SCORES'
    | 'DISPLAY_APCA_SCORES'
    | 'DISPLAY_WCAG_INTERVAL'
    | 'DISPLAY_APCA_INTERVAL'
    | 'JUMP_TO_COLOR'
    | 'COPY_COLOR_HEX'
    | 'OPEN_CONTRAST_REPORT'
}

export interface SourceColorEvent {
  feature:
    | 'RENAME_COLOR'
    | 'REMOVE_COLOR'
    | 'ADD_COLOR'
    | 'UPDATE_HEX'
    | 'UPDATE_LCH'
    | 'SHIFT_HUE'
    | 'SHIFT_CHROMA'
    | 'RESET_HUE'
    | 'RESET_CHROMA'
    | 'DESCRIBE_COLOR'
    | 'SWITCH_ALPHA_MODE'
    | 'UPDATE_BACKGROUND_COLOR'
    | 'REORDER_COLOR'
    | `SET_HUE_CURVE_${ShiftCurve}`
    | `SET_CHROMA_CURVE_${ShiftCurve}`
}

export interface ColorThemeEvent {
  feature:
    | 'RENAME_THEME'
    | 'REMOVE_THEME'
    | 'ADD_THEME'
    | 'ADD_THEME_FROM_DROPDOWN'
    | 'UPDATE_BACKGROUND'
    | 'UPDATE_VISION_SIMULATION_MODE'
    | 'UPDATE_TEXT_COLORS_THEME'
    | 'DESCRIBE_THEME'
    | 'REORDER_THEME'
}

export interface ExportEvent {
  feature:
    | 'TOKENS_NATIVE'
    | 'TOKENS_DTCG'
    | 'TOKENS_STYLE_DICTIONARY_V3'
    | 'TOKENS_UNIVERSAL'
    | 'STYLESHEET_CSS'
    | 'STYLESHEET_SCSS'
    | 'STYLESHEET_LESS'
    | 'TAILWIND_V3'
    | 'TAILWIND_V4'
    | 'APPLE_SWIFTUI'
    | 'APPLE_UIKIT'
    | 'ANDROID_COMPOSE'
    | 'ANDROID_XML'
    | 'CSV'
  colorSpace?: ColorSpaceConfiguration
}

export interface SettingEvent {
  feature:
    | 'RENAME_PALETTE'
    | 'DESCRIBE_PALETTE'
    | 'UPDATE_VIEW'
    | 'UPDATE_COLOR_SPACE'
    | 'UPDATE_VISION_SIMULATION_MODE'
    | 'UPDATE_ALGORITHM'
    | 'UPDATE_TEXT_COLORS_THEME'
}

export interface ActionEvent {
  feature:
    | 'CREATE_PALETTE'
    | 'SYNC_STYLES'
    | 'SYNC_VARIABLES'
    | 'SYNC_TOKENS'
    | 'SIMULATE_PALETTE'
    | 'GENERATE_PALETTE'
    | 'GENERATE_PALETTE_WITH_PROPERTIES'
    | 'GENERATE_SHEET'
    | 'SWITCH_PALETTE'
    | 'SWITCH_PALETTE_WITH_PROPERTIES'
    | 'SWITCH_SHEET'
    | 'UPDATE_DOCUMENT'
  colors?: number
  stops?: number
  units?: number
  creditsCharged?: number
  source?: 'EMBED'
}

export interface TourEvent {
  feature: 'START_TOUR' | 'NEXT_STEP' | 'LEARN_MORE' | 'END_TOUR'
}

export interface PricingEvent {
  feature:
    | 'VIEW_PRICING'
    | 'GO_TO_PRO_WEEK'
    | 'GO_TO_PRO_MONTH'
    | 'GO_TO_PRO_YEAR'
    | 'GO_TO_PRO_LIFETIME'
    | 'GO_TO_ULTIMATE_REQUEST'
    | 'RESET_AND_CONTINUE'
  origin?: string
  offer?: string
}

export interface LanguageEvent {
  lang: Language
}

export interface CreditEvent {
  type: 'EXHAUSTED'
  feature: string
  cost: number
}
