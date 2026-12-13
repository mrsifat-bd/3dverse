import { Bone, Stethoscope, Cpu, Fish, PenTool, Lamp, Gift, Smartphone, Moon, Monitor, Sprout, Frame, Shell, Wand2, Pencil, Tag } from 'lucide-react'

// One icon per category slug, shared by the Home category cards and the Shop
// category boxes. A category the list doesn't know yet gets a neutral tag icon.
export const CATEGORY_ICONS = {
  bones: Bone,
  medical: Stethoscope,
  gadgets: Cpu,
  aquarium: Fish,
  'aquarium-accessories': Shell,
  'desk-accessories': PenTool,
  'desktop-accessories': Monitor,
  'pen-holder': Pencil,
  'phone-stand': Smartphone,
  'home-decor': Lamp,
  'wall-decoration': Frame,
  'plant-pot': Sprout,
  gifts: Gift,
  'islamic-items': Moon,
  customizable: Wand2,
}

export const categoryIcon = (slug) => CATEGORY_ICONS[slug] || Tag
