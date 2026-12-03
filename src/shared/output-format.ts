export const OUTPUT_FORMATS = ['pdf', 'docx', 'doc'] as const

export type OutputFormat = (typeof OUTPUT_FORMATS)[number]
