import { motion } from 'motion/react'

import { transition } from '../../full-calendar-animation'
import { getEventBulletClassName } from '@/lib/full-calendar-color'

export function FullCalendarEventBullet({ color, className }: { color?: string | null; className?: string }) {
  return (
    <motion.div
      className={getEventBulletClassName(color, className)}
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      whileHover={{ scale: 1.2 }}
      transition={transition}
    />
  )
}
