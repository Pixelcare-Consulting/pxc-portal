//* where the next page of a column starts, captured at load so a moved card can't reset it
export type KanbanCursor = { stageChangedAt: string; id: string }

export type KanbanStage = { code: string; name: string; color: string | null; isActive: boolean; probability?: number; status?: string }

export type KanbanColumn<T> = { stage: KanbanStage; total: number; items: T[]; nextCursor: KanbanCursor | null }

export type KanbanPage<T> = { items: T[]; nextCursor: KanbanCursor | null }
