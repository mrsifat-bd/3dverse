// Built-in demo catalog used when Supabase is not configured.
const img = (label) =>
  `https://placehold.co/800x800/E7E2D6/8A8577?text=${encodeURIComponent(label)}`

export const MOCK_PRODUCTS = [
  { id: 'm1', name: 'Human Skull Anatomical Model', slug: 'human-skull-anatomical-model', price: 1200,
    description: 'Life-size 3D printed human skull with removable calvaria. Great for medical and dental students, or as a striking desk piece. Printed in durable PLA with a smooth matte finish.',
    category: 'bones', tags: ['skull', 'anatomy', 'medical', 'study', 'bone'],
    image_url: [img('Skull Model'), img('Skull Side'), img('Skull Base')], in_stock: true, created_at: '2026-06-10T10:00:00Z' },
  { id: 'm2', name: 'Human Heart Cross-Section Model', slug: 'human-heart-cross-section-model', price: 950,
    description: 'Detailed heart model showing chambers, valves and major vessels. Ideal for biology classrooms and clinics. Custom colours available on request.',
    category: 'medical', tags: ['heart', 'anatomy', 'medical', 'organ', 'study'],
    image_url: [img('Heart Model')], in_stock: true, created_at: '2026-06-12T10:00:00Z' },
  { id: 'm3', name: 'Vertebral Column Segment', slug: 'vertebral-column-segment', price: 800,
    description: 'Five-vertebra lumbar spine segment with intervertebral discs. Useful for physiotherapy demonstrations and anatomy revision.',
    category: 'bones', tags: ['spine', 'vertebra', 'anatomy', 'physio', 'bone'],
    image_url: [img('Spine Model')], in_stock: true, created_at: '2026-06-15T10:00:00Z' },
  { id: 'm4', name: 'Custom Name Keyring', slug: 'custom-name-keyring', price: 150,
    description: 'Personalised keyring with any name or short text in Bangla or English. Choose your colour. Perfect small gift or giveaway.',
    category: 'gifts', tags: ['keyring', 'custom', 'name', 'gift', 'personalised'],
    image_url: [img('Name Keyring')], in_stock: true, created_at: '2026-06-18T10:00:00Z' },
  { id: 'm5', name: 'Logo Keyring (Bulk)', slug: 'logo-keyring-bulk', price: 120,
    description: 'Your business logo printed as a durable keyring. Bulk pricing for 25+ pieces — ideal for promotions and events. Contact us for a quote.',
    category: 'gifts', tags: ['keyring', 'logo', 'business', 'bulk', 'promo'],
    image_url: [img('Logo Keyring')], in_stock: true, created_at: '2026-06-20T10:00:00Z' },
  { id: 'm6', name: 'Geometric Planter Pot', slug: 'geometric-planter-pot', price: 450,
    description: 'Low-poly geometric planter with drainage tray, for succulents and small plants. Available in several matte colours.',
    category: 'home-decor', tags: ['planter', 'pot', 'decor', 'plant', 'geometric'],
    image_url: [img('Planter Pot')], in_stock: true, created_at: '2026-06-22T10:00:00Z' },
  { id: 'm7', name: 'Spiral Table Lamp Shade', slug: 'spiral-table-lamp-shade', price: 700,
    description: 'Sculptural spiral lampshade that casts a warm patterned glow. Fits standard E27 bulb holders. A modern centrepiece for any room.',
    category: 'home-decor', tags: ['lamp', 'light', 'decor', 'spiral', 'home'],
    image_url: [img('Lamp Shade')], in_stock: true, created_at: '2026-06-25T10:00:00Z' },
  { id: 'm8', name: 'Personalised Photo Frame', slug: 'personalised-photo-frame', price: 350,
    description: 'Custom photo frame with a name or date printed into the border. A thoughtful gift for birthdays, weddings and anniversaries.',
    category: 'gifts', tags: ['frame', 'photo', 'gift', 'custom', 'personalised'],
    image_url: [img('Photo Frame')], in_stock: true, created_at: '2026-06-28T10:00:00Z' },
  { id: 'm9', name: 'Miniature Articulated Dragon', slug: 'miniature-articulated-dragon', price: 550,
    description: 'Fully articulated print-in-place dragon that bends and poses — no assembly needed. A fun fidget toy and desk companion.',
    category: 'gifts', tags: ['dragon', 'toy', 'articulated', 'fidget', 'gift'],
    image_url: [img('Dragon Toy')], in_stock: false, created_at: '2026-07-01T10:00:00Z' },
  { id: 'm10', name: 'Adjustable Phone Stand', slug: 'adjustable-phone-stand', price: 280,
    description: 'Foldable desk phone stand with adjustable viewing angle. Sturdy, lightweight and compact enough to carry in a bag.',
    category: 'desk-accessories', tags: ['phone', 'stand', 'desk', 'gadget', 'accessory'],
    image_url: [img('Phone Stand')], in_stock: true, created_at: '2026-07-03T10:00:00Z' },
  { id: 'm11', name: 'Cable Organizer Clips (Set of 6)', slug: 'cable-organizer-clips-set', price: 180,
    description: 'Set of six adhesive-backed cable clips to keep charging cables and cords tidy on your desk or bedside table.',
    category: 'desk-accessories', tags: ['cable', 'organizer', 'desk', 'clips', 'accessory'],
    image_url: [img('Cable Clips')], in_stock: true, created_at: '2026-07-05T10:00:00Z' },
  { id: 'm12', name: 'Pelvis Anatomical Model', slug: 'pelvis-anatomical-model', price: 1400,
    description: 'Life-size pelvic bone model with accurate landmarks for anatomy study and patient education. Custom scaling available.',
    category: 'bones', tags: ['pelvis', 'anatomy', 'bone', 'medical', 'study'],
    image_url: [img('Pelvis Model')], in_stock: true, created_at: '2026-07-07T10:00:00Z' },
  // Demo products with variants (prices here are demo values only).
  { id: 'm13', name: 'Mini Skeleton', name_bn: 'মিনি স্কেলেটন', slug: 'mini-skeleton', price: 700,
    description: 'Fully articulated miniature human skeleton for study and display. Available in two sizes.',
    category: 'medical', tags: ['skeleton', 'anatomy', 'medical', 'study'],
    image_url: [img('Mini Skeleton'), img('Mini Skeleton Side')], in_stock: true, created_at: '2026-07-09T10:00:00Z',
    variants_enabled: true, variant_price_from: 650 },
  { id: 'm14', name: 'Geometric Plant Pot', name_bn: 'জিওমেট্রিক প্ল্যান্ট পট', slug: 'geometric-plant-pot', price: 300,
    description: 'Low-poly plant pot with a drainage hole. Choose the size and colour.',
    category: 'home-decor', tags: ['pot', 'plant', 'decor', 'home'],
    image_url: [img('Plant Pot')], in_stock: true, created_at: '2026-07-10T10:00:00Z',
    variants_enabled: true, variant_price_from: 300 },
]

// Demo variant setups (same shape as the database function product_variant_config).
export const MOCK_VARIANT_CONFIGS = {
  m13: {
    groups: [{ id: 'g-size', name: 'Size', name_bn: 'সাইজ', values: [
      { id: 'v-24', value: '24 cm', value_bn: '২৪ সেমি' }, { id: 'v-34', value: '34 cm', value_bn: '৩৪ সেমি' }] }],
    variants: [
      { id: 'mv-24', price: 650, availability: 'in_stock', image_url: null, sort: 1, values: ['v-24'] },
      { id: 'mv-34', price: 950, availability: 'in_stock', image_url: img('Mini Skeleton 34 cm'), sort: 2, values: ['v-34'] },
    ],
  },
  m14: {
    groups: [
      { id: 'g-psize', name: 'Size', name_bn: 'সাইজ', values: [
        { id: 'p-s', value: 'Small', value_bn: 'ছোট' }, { id: 'p-l', value: 'Large', value_bn: 'বড়' }] },
      { id: 'g-color', name: 'Color', name_bn: 'রং', values: [
        { id: 'c-w', value: 'White', value_bn: 'সাদা' }, { id: 'c-b', value: 'Black', value_bn: 'কালো' }] },
    ],
    variants: [
      { id: 'pv-sw', price: 300, availability: 'in_stock', image_url: null, sort: 1, values: ['p-s', 'c-w'] },
      { id: 'pv-sb', price: 320, availability: 'out_of_stock', image_url: img('Plant Pot Black'), sort: 2, values: ['p-s', 'c-b'] },
      { id: 'pv-lw', price: 450, availability: 'in_stock', image_url: img('Plant Pot Large'), sort: 3, values: ['p-l', 'c-w'] },
    ],
  },
}
