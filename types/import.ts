export type ImportErrorEntry = { field: string; message: string }

export type ImportError = { rowNumber: number; row: Record<string, string>; entries: ImportErrorEntry[] }

export type ImportStats = { total: number; processed: number; imported: number; progress: number; errors: ImportError[] }

export type ImportStatus = 'idle' | 'processing' | 'completed'

export type ImportRow = { rowNumber: number; values: Record<string, string> }

export type ImportBatchResult = { imported: number; errors: ImportError[] }

export type LastImport = { fileName: string; finishedAt: string; stats: ImportStats }
