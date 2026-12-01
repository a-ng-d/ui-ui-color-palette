import {
  BaseConfiguration,
  MetaConfiguration,
  normalizeShift,
  ThemeConfiguration,
  ViewConfiguration,
} from '@yelbolt/engine-ui-color-palette'
import { $palette } from '../stores/palette'

export interface PaletteSnapshot {
  base: BaseConfiguration
  themes: Array<ThemeConfiguration>
  meta: MetaConfiguration
}

export const toPaletteStore = (
  palette: PaletteSnapshot
): ReturnType<typeof $palette.get> => {
  const theme = palette.themes.find((theme) => theme.isEnabled)

  return {
    ...$palette.get(),
    id: palette.meta.id,
    name: palette.base.name,
    description: palette.base.description,
    preset: palette.base.preset,
    scale: theme?.scale ?? {},
    shift: {
      chroma: normalizeShift(palette.base.shift?.chroma, 'CHROMA'),
      hue: normalizeShift(palette.base.shift?.hue, 'HUE'),
    },
    areSourceColorsLocked: palette.base.areSourceColorsLocked,
    colors: palette.base.colors.map((color) => ({
      ...color,
      hue: {
        ...color.hue,
        shift: normalizeShift(color.hue?.shift, 'HUE'),
      },
      chroma: {
        ...color.chroma,
        shift: normalizeShift(color.chroma?.shift, 'CHROMA'),
      },
    })),
    colorSpace: palette.base.colorSpace,
    visionSimulationMode: theme?.visionSimulationMode ?? 'NONE',
    algorithmVersion: palette.base.algorithmVersion,
    textColorsTheme: theme?.textColorsTheme ?? {
      lightColor: '#FFFFFF',
      darkColor: '#000000',
    },
    view: (palette.base.view as ViewConfiguration) ?? 'PALETTE',
  }
}
