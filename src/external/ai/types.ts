export interface AiColor {
  name: string
  hex: string
  rgb: {
    r: number
    g: number
    b: number
  }
  description?: string
}

export interface AiColorPalette {
  primary: AiColor
  text: AiColor
  success: AiColor
  warning: AiColor
  alert: AiColor
}

export interface AiUsage {
  promptTokens: number
  completionTokens: number
}
