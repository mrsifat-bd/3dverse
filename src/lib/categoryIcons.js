import {
  Bone, Stethoscope, Cpu, Fish, PenTool, Lamp, Gift, Smartphone, Moon, Monitor, Sprout, Frame, Shell, Wand2, Pencil, Tag,
  LayoutGrid, Flame, GraduationCap,
} from 'lucide-react'

// Each category has an icon, a colour ("tone", defined in globals.css with a
// darker shade for light mode and a lighter one for dark mode) and a small
// motion that fits the icon, played on hover / focus / when picked.
// A category the list doesn't know yet gets a neutral tag in the brand colour.
export const CATEGORY_STYLES = {
  all: { Icon: LayoutGrid, tone: 'clay', motion: 'tiles' },
  popular: { Icon: Flame, tone: 'flame', motion: 'flicker' },
  medical: { Icon: Stethoscope, tone: 'rose', motion: 'beat' },
  education: { Icon: GraduationCap, tone: 'violet', motion: 'hop' },
  bones: { Icon: Bone, tone: 'amber', motion: 'wiggle' },
  'pen-holder': { Icon: Pencil, tone: 'orange', motion: 'write' },
  'phone-stand': { Icon: Smartphone, tone: 'blue', motion: 'buzz' },
  'desk-accessories': { Icon: PenTool, tone: 'cyan', motion: 'write' },
  'desktop-accessories': { Icon: Monitor, tone: 'indigo', motion: 'screen' },
  gadgets: { Icon: Cpu, tone: 'violet', motion: 'spin' },
  'home-decor': { Icon: Lamp, tone: 'gold', motion: 'glow' },
  'wall-decoration': { Icon: Frame, tone: 'brown', motion: 'swing' },
  aquarium: { Icon: Fish, tone: 'sky', motion: 'swim' },
  'aquarium-accessories': { Icon: Shell, tone: 'teal', motion: 'bob' },
  'plant-pot': { Icon: Sprout, tone: 'lime', motion: 'grow' },
  gifts: { Icon: Gift, tone: 'pink', motion: 'hop' },
  'islamic-items': { Icon: Moon, tone: 'emerald', motion: 'rock' },
  customizable: { Icon: Wand2, tone: 'fuchsia', motion: 'sparkle' },
}

const FALLBACK = { Icon: Tag, tone: 'clay', motion: 'wiggle' }

export const categoryStyle = (slug) => CATEGORY_STYLES[slug] || FALLBACK
export const categoryIcon = (slug) => categoryStyle(slug).Icon
