'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, Flame, LayoutGrid } from 'lucide-react'
import { categoryIcon } from '@/lib/categoryIcons'
import { searchProducts, sortProducts, inCategory } from '@/lib/products'
import ProductGrid from './ProductGrid'
import { Select } from './ui/select'
import { useLang, useT } from '@/i18n/client'
import { localized, formatNumber } from '@/lib/format'

// Client-side browser over a product list fetched on the server.
// `features`: optional { [categorySlug]: node } shown above the grid while that
// category is picked (Bones -> the 3D Skeleton Builder card).
export default function ShopBrowser({ products, categories = [], initialQuery = '', initialCategory = 'all', initialPopular = false, features = {} }) {
  const t = useT()
  const lang = useLang()
  const [query, setQuery] = useState(initialQuery)
  const [category, setCategory] = useState(initialCategory)
  const [sort, setSort] = useState('popular')
  const [popularOnly, setPopularOnly] = useState(initialPopular)

  const visible = useMemo(() => {
    let list = products
    if (popularOnly) list = list.filter((p) => p.is_popular)
    if (category !== 'all') list = list.filter((p) => inCategory(p, category))
    list = searchProducts(list, query)
    return sortProducts(list, sort)
  }, [products, query, category, sort, popularOnly])
  // Live product count per category (main or extra category), from the list itself.
  // On phones the boxes scroll sideways: bring a pre-selected category (from a
  // link like /shop?category=bones) into view instead of leaving it hidden.
  const boxesRef = useRef(null)
  const [moreRight, setMoreRight] = useState(false)
  const updateEdge = () => {
    const box = boxesRef.current
    if (box) setMoreRight(box.scrollWidth - box.clientWidth - box.scrollLeft > 4)
  }
  useEffect(() => {
    const box = boxesRef.current
    const active = box?.querySelector('[aria-pressed="true"]')
    if (box && active) {
      const b = box.getBoundingClientRect(), a = active.getBoundingClientRect()
      // Only move when the picked box is (partly) hidden, and keep a little gap.
      if (a.right > b.right || a.left < b.left) box.scrollLeft += a.left - b.left - 16
    }
    updateEdge()
    window.addEventListener('resize', updateEdge)
    return () => window.removeEventListener('resize', updateEdge)
  }, [])
  const counts = useMemo(() => Object.fromEntries(categories.map((c) => [c.slug, products.filter((p) => inCategory(p, c.slug)).length])), [products, categories])

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex w-full items-center gap-2 rounded-full border border-line bg-paper px-4 py-2.5 lg:max-w-md">
          <Search className="h-4 w-4 text-stone" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            type="search"
            placeholder={t('shop.searchPlaceholder')}
            aria-label={t('nav.search')}
            className="w-full bg-transparent text-sm text-ink placeholder:text-stone focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            aria-pressed={popularOnly}
            onClick={() => setPopularOnly((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-medium transition duration-200 hover:scale-[1.02] active:scale-95 ${popularOnly ? 'border-clay bg-clay text-paper' : 'border-line text-ink hover:border-clay/40 hover:text-clay'}`}
          >
            <Flame className="h-4 w-4" /> {t('product.popular')}
          </button>
          <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t('shop.sort')}>
            <option value="popular">{t('shop.sortPopular')}</option>
            <option value="newest">{t('shop.sortNewest')}</option>
            <option value="price-asc">{t('shop.sortPriceAsc')}</option>
            <option value="price-desc">{t('shop.sortPriceDesc')}</option>
          </Select>
        </div>
      </div>
      {/* Categories as tappable boxes (icon + name + count). On phones they sit in two
          rows that scroll sideways; on wider screens they wrap. */}
      <div className="mb-6">
        <h2 id="shop-categories" className="mb-2 text-xs font-medium uppercase tracking-wide text-stone">{t('shop.category')}</h2>
        <div
          ref={boxesRef}
          role="group"
          aria-labelledby="shop-categories"
          data-testid="category-boxes"
          onScroll={updateEdge}
          // On phones a soft fade on the right shows there are more boxes to swipe to.
          className={`-mx-4 grid snap-x grid-flow-col grid-rows-2 auto-cols-max gap-2 overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 sm:[mask-image:none] ${moreRight ? '[mask-image:linear-gradient(to_right,#000_80%,transparent)]' : ''}`}
        >
          <CategoryBox active={category === 'all'} onClick={() => setCategory('all')} Icon={LayoutGrid}
            name={t('shop.allCategories')} count={formatNumber(products.length, lang)} />
          {/* A category with nothing in it right now is left out (unless it is the one picked). */}
          {categories.filter((c) => counts[c.slug] > 0 || category === c.slug).map((c) => (
            <CategoryBox key={c.slug} slug={c.slug} active={category === c.slug} onClick={() => setCategory(c.slug)}
              Icon={categoryIcon(c.slug)} name={localized(c, 'name', lang)} count={formatNumber(counts[c.slug] || 0, lang)} />
          ))}
        </div>
      </div>
      <div className="mb-3 text-sm text-stone" aria-live="polite">{t(visible.length === 1 ? 'shop.countOne' : 'shop.count', { count: formatNumber(visible.length, lang) })}</div>
      {features[category] || null}
      <ProductGrid products={visible} animateKey={`${category}|${sort}|${popularOnly}`} />
    </div>
  )
}

function CategoryBox({ active, onClick, Icon, name, count, slug }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      data-category={slug || 'all'}
      className={`group inline-flex min-h-[44px] snap-start items-center gap-2.5 rounded-xl border py-1.5 pl-1.5 pr-3 text-left text-sm transition duration-200 active:scale-[0.97] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay ${
        active ? 'border-clay bg-clay/10 text-ink shadow-sm' : 'border-line bg-paper text-ink hover:border-clay/40 hover:bg-clay/5'
      }`}
    >
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors ${active ? 'bg-clay text-paper' : 'bg-clay/10 text-clay group-hover:bg-clay/15'}`}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="whitespace-nowrap font-medium">{name}</span>
      <span className={`rounded-full px-1.5 text-xs tabular-nums ${active ? 'bg-clay/15 text-clay' : 'text-stone'}`}>{count}</span>
    </button>
  )
}
