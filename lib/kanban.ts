import { badgeVariants } from '@/components/ui/badge'
import { isBadgeColor } from '@/lib/color'

type StageColumnClassNames = { wrap: string; dot: string }

const DEFAULT_STAGE_COLUMN_CLASS_NAMES: StageColumnClassNames = { wrap: 'bg-card border-border', dot: 'bg-muted-foreground' }

//* the stage's badge colors reused on its column, so a soft pick gives a soft column and a solid pick a solid one
//! badgeVariants also carries the badge's layout (h-5, w-fit, rounded-4xl, px-2), the column overrides it
export function getStageColumnClassNames(color?: string | null): StageColumnClassNames {
  if (!isBadgeColor(color)) return DEFAULT_STAGE_COLUMN_CLASS_NAMES

  const classNames = badgeVariants({ variant: color })
  return { wrap: classNames, dot: classNames }
}
