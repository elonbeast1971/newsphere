import { useEffect, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { SITE_NAME, POLICY_PAGES } from './siteConfig.js'
import { POLICIES } from './policyContent.js'
import {
  SpinnerWave,
  SwiperLazyPreloader,
  TemplatesPareSpinner,
  StarterSitesLoading,
  StripedProgressBar,
} from './components/loaders'

const page = 'mx-auto w-[calc(100%-32px)] max-w-[1270px] @min-[800px]:w-[calc(100%-50px)]'
// On desktop widths where the floating language button would sit over the content column, keep the column clear of it.
// Phones and tablets use the full width; the compact button floats above the content there instead.
const clearLanguageButton = '@min-[1000px]:pl-[84px] @min-[1520px]:pl-0'

type Post = {
  title: string
  slug: string
  tags: string[]
  image: string
  format?: string
  url?: string
  description?: string
  source?: string
  kind?: 'article' | 'brief'
  body?: { whatHappened: string; whyItMatters: string } | null
  sources?: { title: string; source: string; url: string }[]
  category?: string
  publishedAt?: string
}

const tags = ['News', 'Business', 'World', 'Science', 'Health', 'Sport', 'Stories']

// Clean editorial artwork per category, used when a feed item has no photo or its photo fails to load.
const categoryArt = (post: Post) => {
  const category = (post.category || post.tags[0] || 'News').toLowerCase()
  return '/category/' + (tags.some(tag => tag.toLowerCase() === category) ? category : 'news') + '.svg'
}

function timeAgo(value: string | undefined, now: Date) {
  const time = value ? Date.parse(value) : NaN
  if (Number.isNaN(time)) return 'Recently'
  const minutes = Math.floor((now.getTime() - time) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return minutes + (minutes === 1 ? ' minute ago' : ' minutes ago')
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return hours + (hours === 1 ? ' hour ago' : ' hours ago')
  const days = Math.floor(hours / 24)
  if (days < 7) return days + (days === 1 ? ' day ago' : ' days ago')
  return new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

const storyPath = (post: Post) => '/article/' + encodeURIComponent(post.slug)

function mapStories(data: unknown): Post[] {
  if (!Array.isArray(data)) return []
  return data.map((a: any, i: number) => ({
    title: a.title,
    slug: typeof a.slug === 'string' && a.slug ? a.slug : a.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + i,
    tags: [typeof a.category === 'string' && a.category ? a.category : 'News'],
    image: typeof a.image === 'string' && /^https:\/\//.test(a.image) ? a.image : '',
    category: typeof a.category === 'string' && a.category ? a.category : 'News',
    publishedAt: typeof a.publishedAt === 'string' ? a.publishedAt : '',
    url: a.url,
    description: a.rewritten || '',
    source: a.source || '',
    kind: a.kind === 'article' && a.body ? 'article' : 'brief',
    body: a.body && typeof a.body.whatHappened === 'string' && typeof a.body.whyItMatters === 'string' ? a.body : null,
    sources: Array.isArray(a.sources) ? a.sources.filter((x: any) => x && typeof x.url === 'string') : [],
  }))
}

// Article pages are server-rendered with the current stories embedded as JSON, so the
// hydrated page can show the story (and the ticker) straight away instead of a loading state.
function readInitialStories(): Post[] {
  try {
    const el = document.getElementById('initial-news')
    return el ? mapStories(JSON.parse(el.textContent || '[]')) : []
  } catch {
    return []
  }
}

function navigate(href: string) {
  window.history.pushState({}, '', href)
  window.dispatchEvent(new PopStateEvent('popstate'))
  window.scrollTo(0, 0)
}
function onLinkClick(event: MouseEvent<HTMLAnchorElement>, href: string) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  navigate(href)
}
function SiteLink({ href, className = '', children, ...rest }: { href: string; className?: string; children: ReactNode; [key: string]: unknown }) {
  return <a href={href} className={className} onClick={event => onLinkClick(event, href)} {...rest}>{children}</a>
}

function setMetaTag(selector: string, tag: 'meta' | 'link', attr: string, key: string, content: string) {
  let el = document.head.querySelector(selector) as HTMLElement | null
  if (!el) { el = document.createElement(tag); el.setAttribute(attr, key); document.head.appendChild(el) }
  el.setAttribute(tag === 'link' ? 'href' : 'content', content)
}
function usePageMeta(title: string, description: string, path: string) {
  useEffect(() => {
    document.title = title
    const canonical = window.location.origin + path
    setMetaTag('meta[name="description"]', 'meta', 'name', 'description', description)
    setMetaTag('link[rel="canonical"]', 'link', 'rel', 'canonical', canonical)
    setMetaTag('meta[property="og:title"]', 'meta', 'property', 'og:title', title)
    setMetaTag('meta[property="og:description"]', 'meta', 'property', 'og:description', description)
    setMetaTag('meta[property="og:url"]', 'meta', 'property', 'og:url', canonical)
  }, [title, description, path])
}

type OpenPost = (post: Post) => void
type Filter = (tag: string) => void

const glyphs = {
  home: '\uf015', search: '\uf002', down: '\uf078', up: '\uf077', left: '\uf053', right: '\uf054', close: '\uf00d',
  clock: '\uf017', edit: '\uf044', fire: '\uf06d', bolt: '\uf0e7', camera: '\uf030', video: '\uf03d',
  desktop: '\uf108', tablet: '\uf3fa', mobile: '\uf3cd', facebook: '\uf39e', x: '\ue61b',
  linkedin: '\uf0e1', vk: '\uf189', youtube: '\uf167', instagram: '\uf16d',
}
function Icon({ name, className = '' }: { name: keyof typeof glyphs; className?: string }) {
  const brand = ['facebook', 'x', 'linkedin', 'vk', 'youtube', 'instagram'].includes(name)
  const face = brand ? "[font-family:'News_Brands']" : name === 'clock' || name === 'edit' ? "[font-family:'News_Regular_Icons']" : "[font-family:'News_Icons']"
  return <span aria-hidden="true" className={`inline-block font-normal ${face} ${className}`}>{glyphs[name]}</span>
}

function Picture({
  file,
  fallback = '',
  alt = '',
  className = '',
  showSpinner = true,
  compactSpinner = false,
}: {
  file: string
  fallback?: string
  alt?: string
  className?: string
  external?: boolean
  showSpinner?: boolean
  compactSpinner?: boolean
}) {
  // 0: story photo, 1: category artwork, 2: plain block (both failed)
  const [stage, setStage] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const src = stage === 0 && file ? file : stage < 2 && fallback ? fallback : ''

  useEffect(() => {
    setLoaded(Boolean(imgRef.current?.complete && imgRef.current.naturalWidth > 0))
  }, [src])

  if (!src) return <span role={alt ? 'img' : undefined} aria-label={alt || undefined} className={`block bg-[#3d3d3d] ${className}`} />
  if (!showSpinner) {
    return (
      <img
        ref={imgRef}
        key={src}
        className={`block object-cover ${className}`}
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setStage(current => current === 0 && file && fallback ? 1 : 2)}
      />
    )
  }
  return (
    <span className={`relative block overflow-hidden bg-[#3d3d3d] ${className}`}>
      {!loaded && <SwiperLazyPreloader color="white" compact={compactSpinner} label={alt ? `Loading image: ${alt}` : 'Loading image'} />}
      <img
        ref={imgRef}
        key={src}
        className="block h-full w-full object-cover"
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => {
          setLoaded(false)
          setStage(current => current === 0 && file && fallback ? 1 : 2)
        }}
      />
    </span>
  )
}

function FeedLoadingState() {
  return (
    <div className="mx-auto flex max-w-[320px] flex-col items-center justify-center gap-4 px-4 py-12 text-center">
      <TemplatesPareSpinner label="Loading latest stories" />
      <StarterSitesLoading text="Loading latest stories…" className="font-heading text-[15px] font-medium text-[#333]" />
      <StripedProgressBar value={65} active label="Loading latest stories" className="mb-0" />
    </div>
  )
}

function SectionTitle({ children, center, tools }: { children: ReactNode; center?: boolean; tools?: ReactNode }) {
  return <div className={`relative mb-[10px] flex items-end border-b-2 border-black/10 ${center ? 'justify-center' : 'justify-between'}`}>
    <h2 className="-mb-[2px] border-b-[2px] border-gold pr-[10px] pb-[4px] font-heading text-[22px] leading-[1.3] font-bold tracking-[.025em] text-black uppercase [overflow-wrap:anywhere]">{center && <span className="inline-block w-[10px]" />}{children}</h2>{tools}
  </div>
}

function Categories({ post, filter, dark, compact }: { post: Post; filter: Filter; dark?: boolean; compact?: boolean }) {
  return <div className={`flex flex-wrap gap-x-2 leading-[1.3] ${compact ? 'text-[12px]' : 'text-[14px]'} ${dark ? 'text-gold' : ''}`}>
    {post.tags.map(tag => <button key={tag} onClick={() => filter(tag)} className={`relative mb-[5px] border-b pb-[4px] after:absolute after:inset-x-0 after:top-1/2 after:h-[32px] after:-translate-y-1/2 hover:underline ${dark ? 'border-white' : 'border-gold'}`}>{tag}</button>)}
  </div>
}

function Meta({ now, source, published }: { now: Date; source?: string; published?: string }) {
  const label = timeAgo(published, now)
  const time = published && !Number.isNaN(Date.parse(published)) ? published : undefined
  return <div className="mt-[10px] flex flex-wrap gap-x-[11px] text-[12px] leading-5">
    <span><Icon name="clock" /> {time ? <time dateTime={time} title={new Date(time).toLocaleString('en-US')}>{label}</time> : label}</span>
    {source && <span><Icon name="edit" /> {source}</span>}
  </div>
}

type PostProps = { post: Post; open: OpenPost; filter: Filter }
function Headline({ post, open, className = '' }: Pick<PostProps, 'post' | 'open'> & { className?: string }) {
  const href = storyPath(post)
  return <h3 className={`font-heading leading-[1.3] font-bold ${className}`}><a href={href} className="text-left hover:underline" onClick={event => { event.preventDefault(); open(post) }}>{post.title}</a></h3>
}

function Thumbnail({ post, open, filter, dark, compact, rank, height = 'h-[100px]' }: PostProps & { dark?: boolean; compact?: boolean; rank?: number; height?: string }) {
  return <article className={`flex min-w-0 ${rank ? 'items-center gap-[15px] bg-[#222] px-[10px]' : dark ? 'bg-[#272727]' : 'bg-white'}`}>
    {rank ? <a href={storyPath(post)} onClick={event => { event.preventDefault(); open(post) }} aria-label={`Open story ${rank}: ${post.title}`} className="grid h-[34px] w-[29px] shrink-0 place-items-center bg-gold text-[16px] font-bold text-ink">{rank}</a>
      : <a href={storyPath(post)} onClick={event => { event.preventDefault(); open(post) }} aria-label={`Open: ${post.title}`} className={`block w-1/4 shrink-0 self-stretch ${height}`}><Picture key={post.image} file={post.image} fallback={categoryArt(post)} external compactSpinner className="h-full w-full" /></a>}
    <div className={`flex min-w-0 flex-1 flex-col justify-center py-[9px] ${rank ? 'min-h-[100px] pr-[8px]' : 'px-[15px]'}`}>
      <Categories post={post} filter={filter} dark={dark} compact={compact} />
      <Headline post={post} open={open} className="text-[14px]" />
    </div>
  </article>
}

function Photo({ post, open, className }: Pick<PostProps, 'post' | 'open'> & { className: string }) {
  return <a href={storyPath(post)} onClick={event => { event.preventDefault(); open(post) }} aria-label={`Open: ${post.title}`} className={`relative block w-full overflow-hidden bg-[#3d3d3d] text-white ${className}`}>
    <Picture key={post.image} file={post.image} fallback={categoryArt(post)} external className="h-full w-full" />
  </a>
}

function FeatureCard({ post, open, filter, now, variant = 'grid' }: PostProps & { now: Date; variant?: 'hero' | 'grid' | 'carousel' | 'row' }) {
  const hero = variant === 'hero'
  const row = variant === 'row'
  const carousel = variant === 'carousel'
  return <article className={`min-w-0 ${hero ? 'bg-[#222] text-white' : 'bg-white'} ${row ? 'grid @min-[650px]:grid-cols-[49.15%_1fr]' : ''}`}>
    <Photo post={post} open={open} className={hero ? 'aspect-video @min-[1000px]:aspect-[1.255]' : row ? 'h-[260px] @min-[650px]:h-[300px]' : carousel ? 'h-[180px]' : 'h-[280px] @max-[600px]:h-[220px]'} />
    <div className={`flex min-w-0 flex-col justify-center ${row ? 'p-[20px] @min-[650px]:py-[25px] @min-[650px]:pr-[15px] @min-[650px]:pl-[30px]' : 'px-[15px] pt-[18px] pb-[17px]'}`}>
      <Categories post={post} filter={filter} dark={hero} compact={hero} />
      <Headline post={post} open={open} className={`${carousel ? 'text-[16px]' : 'text-[22px]'} ${carousel || hero ? '' : 'mt-[2px]'}`} />
      <Meta now={now} source={post.source} published={post.publishedAt} />
      {row && <p className="mt-5 leading-6 text-[#414141]">{post.description || ''}</p>}
    </div>
  </article>
}

const byNewest = (posts: Post[]) => [...posts].sort((a, b) => (Date.parse(b.publishedAt || '') || 0) - (Date.parse(a.publishedAt || '') || 0))
// Takes count posts starting at start, wrapping around (without repeats) when there are fewer stories.
function postRange(posts: Post[], start: number, count: number) {
  if (!posts.length) return []
  const out: Post[] = []
  for (let i = 0; i < Math.min(count, posts.length); i += 1) out.push(posts[(start + i) % posts.length])
  return out
}
const tabs = [
  { label: 'Latest', icon: 'clock', pick: (posts: Post[]) => byNewest(posts).slice(0, 5) },
  { label: 'Popular', icon: 'fire', pick: (posts: Post[]) => postRange(posts, 5, 5) },
  { label: 'Trending', icon: 'bolt', pick: (posts: Post[]) => postRange(posts, 10, 5) },
] as const
function NewsTabs({ open, filter, dark = false, posts }: { open: OpenPost; filter: Filter; dark?: boolean; posts: Post[] }) {
  const [selected, setSelected] = useState(0)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const id = dark ? 'banner-news' : 'sidebar-news'
  return <section className={`min-w-0 ${dark ? '' : 'bg-white p-[10px]'}`} aria-label="Browse stories">
    <div role="tablist" aria-label="Story ordering" className={`mb-[9px] grid grid-cols-3 ${dark ? 'bg-[#272727]' : 'border-b-2 border-black/10'}`}>
      {tabs.map(({ label, icon }, index) => <button key={label} id={`${id}-${index}`} ref={el => { refs.current[index] = el }} role="tab" aria-selected={selected === index} aria-controls={`${id}-panel`} tabIndex={selected === index ? 0 : -1} onClick={() => setSelected(index)} onKeyDown={event => {
        const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1
        if (next !== -1) { event.preventDefault(); setSelected(next); refs.current[next]?.focus() }
      }} className={`min-h-[43px] px-1 font-heading text-[14px] font-bold @min-[1000px]:text-[16px] ${dark ? selected === index ? 'bg-gold text-ink' : 'hover:bg-[#383838]' : selected === index ? '-mb-[2px] border-b-2 border-gold' : 'text-[#6a6a6a] hover:text-ink'}`}>
        <Icon name={icon} className="mr-1 text-[.85em]" />{label}
      </button>)}
    </div>
    <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${selected}`} className="grid gap-[10px]">
      {tabs[selected].pick(posts).map((post, index) => <Thumbnail key={post.slug || index} post={post} filter={filter} open={open} dark={dark} compact={dark} height={dark ? 'h-[90px]' : 'h-[100px]'} />)}
    </div>
  </section>
}

const socials = [
  ['facebook', 'Facebook', 'https://facebook.com', '#3b5998'],
  ['x', 'X', 'https://x.com', '#0a0a0a'],
  ['linkedin', 'LinkedIn', 'https://linkedin.com', '#0077b5'],
  ['youtube', 'YouTube', 'https://youtube.com', '#d11717'],
  ['instagram', 'Instagram', 'https://instagram.com', '#3f729b'],
] as const
function SocialLinks() {
  return <div className="flex shrink-0 justify-center">
    {socials.map(([icon, label, href, color]) => <a key={icon} aria-label={label} href={href} target="_blank" rel="noreferrer" style={{ color }} className="grid size-[30px] place-items-center bg-white text-[13px] hover:bg-gold border-r border-paper"><Icon name={icon} /></a>)}
  </div>
}

function SliderControls({ onStep, className = '' }: { onStep: (direction: number) => void; className?: string }) {
  return <div className={`flex gap-1 ${className}`}>
    <button onClick={() => onStep(-1)} aria-label="Previous story" className="grid size-9 place-items-center bg-ink text-[13px] text-white hover:bg-gold hover:text-ink"><Icon name="left" /></button>
    <button onClick={() => onStep(1)} aria-label="Next story" className="grid size-9 place-items-center bg-ink text-[13px] text-white hover:bg-gold hover:text-ink"><Icon name="right" /></button>
  </div>
}

function BreakingTicker({ posts, open }: { posts: Post[]; open: OpenPost }) {
  const tickerPosts = [0, 1, 2, 3, 4].filter(i => posts[i])
  // Keep the 45px ticker row reserved while stories load so the content below does not jump down when they arrive.
  if (!posts.length) return <div className="bg-paper" aria-hidden="true">
    <div className={`${page} flex min-w-0`}>
      <div className="min-h-[45px] shrink-0 bg-[#b50000] px-[14px] flex items-center text-[14px] font-bold text-white">EXCLUSIVE</div>
      <div className="min-h-[45px] min-w-0 flex-1" />
    </div>
  </div>
  return <>
    <div className="bg-paper">
      <div className={`${page} flex min-w-0`}>
        <div className="min-h-[45px] shrink-0 bg-[#b50000] px-[14px] flex items-center text-[14px] font-bold text-white">EXCLUSIVE</div>
        <div className="ml-[10px] min-w-0 flex-1 overflow-hidden">
          <div className="ticker-track flex items-center gap-x-[49px] py-0">
            {[...tickerPosts, ...tickerPosts].map((index, i) => posts[index] && (
              <a key={i} href={storyPath(posts[index])} className="flex min-h-[45px] shrink-0 items-center gap-[5px] text-[14px] font-bold hover:underline" onClick={event => { event.preventDefault(); open(posts[index]) }}>
                <span className="relative grid size-[30px] shrink-0 place-items-center overflow-hidden rounded-full text-white">
                  <Picture file={posts[index].image} fallback={categoryArt(posts[index])} external showSpinner={false} className="absolute inset-0 size-full brightness-[.66]" />
                  <span className="relative text-[16px]">{(index % 5) + 1}</span>
                </span>
                {posts[index].title}
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  </>
}
function HomeContent({ open, filter, now, popularLabel, posts }: { open: OpenPost; filter: Filter; now: Date; popularLabel: string; posts: Post[] }) {
  const [hero, setHero] = useState(0)
  const [carousel, setCarousel] = useState(0)
  const [slider, setSlider] = useState(0)
  const tickerPosts = [0, 1, 2, 3, 4].filter(i => posts[i])
  const wrap = (index: number) => posts.length ? (index + posts.length) % posts.length : 0
  const activeSlide = posts[wrap(14 + slider)] || posts[0]

  return <>
      <BreakingTicker posts={posts} open={open} />
    <section id="headlines" aria-label="Top stories" className="bg-[#121212] text-white">
      <div className={`${page} ${clearLanguageButton} grid gap-5 pt-[30px] pb-[15px] @min-[740px]:grid-cols-2 @min-[1000px]:grid-cols-[324fr_496fr_410fr]`}>
        <div className="order-2 grid content-start gap-[12px] @min-[1000px]:order-1">
          {posts.slice(0, 5).map((post, index) => <Thumbnail key={post.slug || index} rank={index + 1} post={post} open={open} filter={filter} dark compact />)}
        </div>
        <div className="group relative order-1 min-w-0 self-start @min-[740px]:col-span-2 @min-[1000px]:order-2 @min-[1000px]:col-span-1">
          {posts[hero] && <FeatureCard post={posts[hero]} open={open} filter={filter} now={now} variant="hero" />}
          <SliderControls className="absolute top-3 right-3 opacity-100 @min-[1000px]:opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" onStep={step => setHero(wrap(hero + step))} />
        </div>
        <div className="order-3"><NewsTabs dark open={open} filter={filter} posts={posts} /></div>
      </div>
    </section>
    <main className={`${page} ${clearLanguageButton} pt-[52px] pb-[40px]`}>
      <section id="featured" className="mb-[50px]">
        <SectionTitle center>Featured Story</SectionTitle>
        <div className="grid gap-5 @min-[630px]:grid-cols-2 @min-[1000px]:grid-cols-3">
          {postRange(posts, 5, 6).map(post => <Thumbnail key={post.slug} post={post} open={open} filter={filter} compact />)}
        </div>
      </section>
      <div className="grid items-start gap-5 @min-[940px]:grid-cols-[879fr_371fr]">
        <div className="min-w-0">
          <section id="carousel" className="group mb-[22px]">
            <SectionTitle tools={<SliderControls className="opacity-100 @min-[1000px]:opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" onStep={step => setCarousel(wrap(carousel + step))} />}>Posts Carousel</SectionTitle>
            <div className="grid gap-5 @min-[540px]:grid-cols-2 @min-[780px]:grid-cols-3">
              {[0, 1, 2].map((index) => posts[wrap(11 + carousel + index)] && <div key={index} className={`min-w-0 ${index === 1 ? 'hidden @min-[540px]:block' : index === 2 ? 'hidden @min-[780px]:block' : ''}`}><FeatureCard variant="carousel" post={posts[wrap(11 + carousel + index)]} open={open} filter={filter} now={now} /></div>)}
            </div>
          </section>
          <section id="posts-list" className="mb-[22px]">
            <SectionTitle>Latest Posts</SectionTitle>
            <div className="grid gap-5 @min-[620px]:grid-cols-2">
              {byNewest(posts).slice(0, 10).map(post => <Thumbnail key={post.slug} post={post} open={open} filter={filter} />)}
            </div>
          </section>
          <section id="slider" className="group">
            <SectionTitle>Featured Slider</SectionTitle>
            {activeSlide && <div className="relative aspect-[1.675] min-h-[300px] w-full min-w-0 max-w-full overflow-hidden bg-ink text-white">
              <a href={storyPath(activeSlide)} className="absolute inset-0 w-full" onClick={event => { event.preventDefault(); open(activeSlide) }} aria-label={`Open: ${activeSlide.title}`}>
                <Picture key={activeSlide.image} file={activeSlide.image} fallback={categoryArt(activeSlide)} external className="size-full" />
                <span className="absolute inset-0 bg-linear-to-t from-black/85 via-transparent to-transparent" />
              </a>
              <div className="pointer-events-none absolute inset-x-[25px] bottom-[25px] [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
                <Categories post={activeSlide} filter={filter} />
                <Headline post={activeSlide} open={open} className="mt-2 text-[23px] @min-[780px]:text-[32px]" /><Meta now={now} source={activeSlide.source} published={activeSlide.publishedAt} />
              </div>
              <SliderControls className="absolute top-3 right-3 opacity-100 @min-[1000px]:opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" onStep={step => setSlider(wrap(slider + step))} />
            </div>}
          </section>
        </div>
        <aside className="grid min-w-0 gap-[30px] @min-[940px]:sticky @min-[940px]:top-[90px]">
          <NewsTabs open={open} filter={filter} posts={posts} />
        </aside>
      </div>
    </main>
  </>
}

const languages = [['EN', 'English'], ['ES', 'Español'], ['FR', 'Français'], ['DE', 'Deutsch']] as const
const interfaceText = {
  EN: { search: 'Search', popular: 'Popular Tags', home: 'Home' },
  ES: { search: 'Buscar', popular: 'Etiquetas populares', home: 'Inicio' },
  FR: { search: 'Rechercher', popular: 'Tags populaires', home: 'Accueil' },
  DE: { search: 'Suchen', popular: 'Beliebte Schlagwörter', home: 'Startseite' },
}


const splitParagraphs = (text: string) => text.split(/\n\s*\n/).map(t => t.trim()).filter(Boolean)

function SourcesList({ sources }: { sources: { title: string; source: string; url: string }[] }) {
  if (!sources.length) return null
  return <section className="mt-8 border-t-2 border-black/10 pt-5">
    <h2 className="mb-3 border-b-[2px] border-gold pb-[4px] font-heading text-[20px] font-bold uppercase tracking-[.025em]">Sources</h2>
    <ul className="grid gap-2 pl-5 [list-style:disc]">
      {sources.map(item => <li key={item.url} className="leading-6">
        <a href={item.url} target="_blank" rel="nofollow noopener noreferrer" className="underline decoration-gold decoration-2 underline-offset-2 hover:text-[#8a6400]">{item.title}</a>
        {item.source && <span className="text-[13px] text-[#6a6a6a]"> ({item.source})</span>}
      </li>)}
    </ul>
  </section>
}

function PageLayout({ sidebar, children, posts, open, filter }: { sidebar?: boolean; children: ReactNode; posts: Post[]; open: OpenPost; filter: Filter }) {
  return <main className={`${page} ${clearLanguageButton} pt-[40px] pb-[50px]`}>
    <div className={sidebar ? 'grid items-start gap-5 @min-[940px]:grid-cols-[879fr_371fr]' : ''}>
      <div className="min-w-0 bg-white px-[20px] py-[26px] @min-[650px]:px-[36px] @min-[650px]:py-[34px]">{children}</div>
      {sidebar && <aside className="grid min-w-0 gap-[30px] @min-[940px]:sticky @min-[940px]:top-[90px]">
        {posts.length > 0 && <NewsTabs open={open} filter={filter} posts={posts} />}
        <section className="bg-white p-[15px]">
          <SectionTitle>Newsphere</SectionTitle>
          <ul className="grid gap-1 text-[14px]">
            {POLICY_PAGES.map(item => <li key={item.path}><SiteLink href={item.path} className="inline-flex min-h-[36px] items-center hover:underline">{item.label}</SiteLink></li>)}
          </ul>
        </section>
      </aside>}
    </div>
  </main>
}

function PageHeading({ children }: { children: ReactNode }) {
  return <h1 className="mb-4 border-b-2 border-black/10 pb-3 font-heading text-[28px] leading-tight font-bold @min-[650px]:text-[34px]">{children}</h1>
}

function ArticlePage({ slug, posts, status, open, filter, now }: { slug: string; posts: Post[]; status: string; open: OpenPost; filter: Filter; now: Date }) {
  const post = posts.find(item => item.slug === slug)
  const isArticle = Boolean(post && post.kind === 'article' && post.body)
  usePageMeta(post ? `${post.title} | ${SITE_NAME}` : `Story | ${SITE_NAME}`, post?.description || 'News story on Newsphere', '/article/' + encodeURIComponent(slug))
  if (!post) {
    return <PageLayout posts={posts} open={open} filter={filter}>
      {status === 'loading' ? <div className="min-h-[100vh] py-16"><FeedLoadingState /></div> : <div className="py-12 text-center">
        <PageHeading>{status === 'error' ? 'Stories temporarily unavailable' : 'Story not found'}</PageHeading>
        <p className="mb-5">{status === 'error' ? 'Please try again later.' : 'This story may have moved out of the latest headlines.'}</p>
        <SiteLink href="/" className="inline-flex min-h-[44px] items-center bg-gold px-4 font-bold text-ink">Back to homepage</SiteLink>
      </div>}
    </PageLayout>
  }
  const sources = post.sources && post.sources.length ? post.sources : post.url ? [{ title: post.title, source: post.source || '', url: post.url }] : []
  return <PageLayout sidebar posts={posts} open={open} filter={filter}>
    <article>
      <SiteLink href="/" className="mb-4 inline-flex min-h-[36px] items-center font-bold hover:underline"><Icon name="left" className="mr-2 text-[12px]" />Back to homepage</SiteLink>
      <Categories post={post} filter={filter} />
      {isArticle ? null : <p className="mb-3 inline-block bg-gold px-2 py-[2px] font-heading text-[12px] font-bold uppercase tracking-[.05em] text-ink">Brief</p>}
      <PageHeading>{post.title}</PageHeading>
      <Meta now={now} source={post.source} published={post.publishedAt} />
      {isArticle && post.body ? <>
        <p className="my-6 border-l-4 border-gold pl-4 text-[18px] leading-7 font-medium">{post.description}</p>
        <section className="mt-6">
          <h2 className="mb-3 font-heading text-[22px] font-bold">What happened</h2>
          {splitParagraphs(post.body.whatHappened).map((para, i) => <p key={i} className="mb-4 leading-7 text-[#333]">{para}</p>)}
        </section>
        <section className="mt-6">
          <h2 className="mb-3 font-heading text-[22px] font-bold">Why it matters</h2>
          {splitParagraphs(post.body.whyItMatters).map((para, i) => <p key={i} className="mb-4 leading-7 text-[#333]">{para}</p>)}
        </section>
        <p className="mt-6 text-[13px] text-[#6a6a6a]">AI-assisted write-up based on the reporting linked below. Read how we work in our <SiteLink href="/editorial-policy" className="underline">Editorial Policy</SiteLink>.</p>
      </> : <div className="my-6">
        <p className="mb-4 leading-7 text-[#333]">{post.description}</p>
      </div>}
      <SourcesList sources={sources} />
    </article>
  </PageLayout>
}

function PolicyPage({ path, posts, open, filter }: { path: string; posts: Post[]; open: OpenPost; filter: Filter }) {
  const policy = POLICIES[path as keyof typeof POLICIES]
  usePageMeta(`${policy?.title || 'Page not found'} | ${SITE_NAME}`, policy?.description || '', path)
  if (!policy) return <PageLayout posts={posts} open={open} filter={filter}><PageHeading>Page not found</PageHeading><SiteLink href="/" className="font-bold underline">Back to homepage</SiteLink></PageLayout>
  return <PageLayout sidebar posts={posts} open={open} filter={filter}>
    <SiteLink href="/" className="mb-4 inline-flex min-h-[36px] items-center font-bold hover:underline"><Icon name="left" className="mr-2 text-[12px]" />Back to homepage</SiteLink>
    <PageHeading>{policy.title}</PageHeading>
    {policy.sections.map(section => <section key={section.heading} className="mb-6">
      <h2 className="mb-2 font-heading text-[20px] font-bold">{section.heading}</h2>
      {section.paragraphs.map((para, i) => <p key={i} className="mb-3 leading-7 text-[#333]">{para}</p>)}
    </section>)}
    <nav aria-label="Site policies" className="mt-8 flex flex-wrap gap-x-4 gap-y-2 border-t-2 border-black/10 pt-4 text-[14px]">
      {POLICY_PAGES.filter(item => item.path !== path).map(item => <SiteLink key={item.path} href={item.path} className="hover:underline">{item.label}</SiteLink>)}
    </nav>
  </PageLayout>
}

export default function App() {
  const [search, setSearch] = useState(false)
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<{ title: string; items: Post[] } | null>(null)
  const [languageMenu, setLanguageMenu] = useState(false)
  const [language, setLanguage] = useState<keyof typeof interfaceText>('EN')
  const [scrolled, setScrolled] = useState(false)
  const [initialPosts] = useState<Post[]>(readInitialStories)
  const [posts, setPosts] = useState<Post[]>(initialPosts)
  const [newsStatus, setNewsStatus] = useState<'loading' | 'ready' | 'error'>(initialPosts.length ? 'ready' : 'loading')
  const [reloadKey, setReloadKey] = useState(0)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [path, setPath] = useState(() => window.location.pathname.replace(/\/+$/, '') || '/')
  const resultsTitle = useRef<HTMLHeadingElement | null>(null)
  const nav = useRef<HTMLElement | null>(null)
  const now = new Date()
  const strings = interfaceText[language]

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 25000)
    let cancelled = false
    async function loadNews() {
      // Article pages already carry the server-rendered stories; keep them so the page does not swap
      // to a different version (e.g. full write-up vs brief) and shift after hydration.
      if (initialPosts.length) return
      setNewsStatus('loading')
      try {
        const res = await fetch('/api/stories', { signal: controller.signal })
        if (res.status === 503) {
          if (!cancelled) setNewsStatus('error')
          return
        }
        if (!res.ok) throw new Error('Stories endpoint failed')
        const data = await res.json()
        if (cancelled) return
        if (!Array.isArray(data) || !data.length) {
          if (!initialPosts.length) setNewsStatus('error')
          return
        }

        const mapped: Post[] = mapStories(data)

        if (mapped.length) {
          setPosts(mapped)
          setNewsStatus('ready')
        } else {
          setNewsStatus('error')
        }
      } catch (err) {
        if (cancelled) return
        console.error('Failed to load stories:', err)
        if (!initialPosts.length) setNewsStatus('error')
      } finally {
        window.clearTimeout(timer)
      }
    }
    loadNews()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [reloadKey, initialPosts])

  useEffect(() => {
    const onPop = () => { setPath(window.location.pathname.replace(/\/+$/, '') || '/'); setResult(null) }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 180)
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])
  useEffect(() => { if (result) resultsTitle.current?.focus() }, [result])
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => { if (event.target instanceof Node && !nav.current?.contains(event.target)) { setSearch(false); setCategoriesOpen(false) } }
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setSearch(false); setLanguageMenu(false); setCategoriesOpen(false) } }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeOnEscape) }
  }, [])
  const filter: Filter = tag => {
    if (path !== '/') { navigate('/'); setPath('/') }
    const wanted = tag.toLowerCase()
    // "Stories" lists every story; other CATEGORIES entries match the story's category exactly.
    const items = wanted === 'stories' ? posts : posts.filter(post => (post.category || '').toLowerCase() === wanted || post.tags.some(x => x.toLowerCase() === wanted))
    setResult({ title: tag, items })
    setCategoriesOpen(false)
  }
  const open: OpenPost = post => { navigate(storyPath(post)); setPath(storyPath(post)); setResult(null) }
  const onSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const term = query.trim()
    if (!term) return
    setSearch(false)
    if (path !== '/') { navigate('/'); setPath('/') }
    setResult({ title: `Search results for “${term}”`, items: posts.filter(post => `${post.title} ${post.tags.join(' ')} ${post.description || ''}`.toLowerCase().includes(term.toLowerCase())) })
  }
  const goHome = () => { if (path !== '/') { navigate('/'); setPath('/') } setResult(null); setCategoriesOpen(false); window.scrollTo(0, 0) }

  return <div className="min-h-screen bg-paper">
    <SpinnerWave />
    <div id="top" className="@container mx-auto min-h-screen">
      <header className="bg-ink text-white">
        <div className={`${page} flex min-h-[43px] items-center justify-between gap-2`}>
          <div className="flex items-center gap-[15px]">
            <time className="text-[14px] font-medium @min-[650px]:text-[16px]">{now.toLocaleDateString(language === 'EN' ? 'en-US' : language.toLowerCase(), { month: 'long', day: 'numeric', year: 'numeric' })}</time>
          </div>
          <div className="hidden @min-[540px]:block"><SocialLinks /></div>
        </div>
        <div className="bg-[#1a1a1a] bg-[linear-gradient(#000a,#000a),url('/masthead.webp')] bg-cover bg-[center_30%] h-[140px] @min-[740px]:h-[180px] flex items-center">
          <div className={`${page} py-0`}>
            <h1 className="font-heading text-[30px] leading-tight font-bold @min-[740px]:text-[40px]"><button onClick={goHome}>NEWSPHERE</button></h1>
          </div>
        </div>
        <nav ref={nav} aria-label="Main navigation" className={`${page} relative flex min-h-[50px] flex-wrap items-stretch`}>
          <button onClick={goHome} aria-label={strings.home} className="grid min-h-[50px] w-[46px] place-items-center bg-gold text-[20px] text-ink"><Icon name="home" /></button>
          
          <div className="relative flex items-stretch">
            <button 
              onClick={() => setCategoriesOpen(!categoriesOpen)} 
              aria-expanded={categoriesOpen}
              className="flex items-center gap-[5px] px-4 font-heading text-[14px] font-bold uppercase hover:text-gold"
            >
              Categories <Icon name={categoriesOpen ? 'up' : 'down'} className="text-[10px]" />
            </button>
            {categoriesOpen && (
              <ul className="absolute top-full left-0 z-30 min-w-[180px] border-t-2 border-gold bg-[#222] shadow-lg">
                {tags.map(tag => (
                  <li key={tag}>
                    <button 
                      className="min-h-[44px] w-full px-4 text-left text-[14px] hover:bg-gold hover:text-ink" 
                      onClick={() => filter(tag)}
                    >
                      {tag}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="hidden items-stretch @min-[900px]:flex">
            {POLICY_PAGES.slice(0, 3).map(item => <SiteLink key={item.path} href={item.path} className={`flex items-center px-3 font-heading text-[14px] font-bold uppercase hover:text-gold ${path === item.path ? 'text-gold' : ''}`}>{item.label}</SiteLink>)}
          </div>

          <button aria-label={strings.search} aria-expanded={search} onClick={() => setSearch(!search)} className="ml-auto grid min-h-[50px] w-[32px] place-items-center hover:text-gold"><Icon name="search" /></button>
          {search && <form onSubmit={onSearch} className="absolute top-full right-0 z-30 flex w-[min(320px,100%)] border-t-2 border-gold bg-ink p-2 shadow-xl">
            <input autoFocus value={query} onChange={event => setQuery(event.target.value)} type="search" required aria-label={strings.search} placeholder={`${strings.search}…`} className="min-w-0 flex-1 bg-white px-3 text-ink" />
            <button className="min-h-[44px] bg-gold px-4 font-bold text-ink">{strings.search}</button>
          </form>}
        </nav>
      </header>
      {path !== '/' && <BreakingTicker posts={posts} open={open} />}
      {path.startsWith('/article/') ? (
        <ArticlePage slug={decodeURIComponent(path.slice('/article/'.length))} posts={posts} status={newsStatus} open={open} filter={filter} now={now} />
      ) : path !== '/' ? (
        <PolicyPage path={path} posts={posts} open={open} filter={filter} />
      ) : posts.length === 0 ? (
        <>
        <BreakingTicker posts={posts} open={open} />
        <main className={`${page} ${clearLanguageButton} min-h-[100vh] py-20 text-center`}>
          {newsStatus === 'loading' ? (
            <FeedLoadingState />
          ) : (
            <div role="status">
              <p>Stories are temporarily unavailable. Please try again later.</p>
              <button onClick={() => setReloadKey(key => key + 1)} className="mt-5 inline-flex min-h-[44px] items-center bg-gold px-4 font-bold text-ink">Try again</button>
            </div>
          )}
        </main>
        </>
      ) : result ? (
        <main className={`${page} ${clearLanguageButton} min-h-[55vh] py-8`}>
          <button onClick={goHome} className="mb-3 min-h-[44px] font-bold hover:underline"><Icon name="left" className="mr-2 text-[12px]" />Back to homepage</button>
          <h2 ref={resultsTitle} tabIndex={-1} className="border-b-2 border-gold pb-2 font-heading text-[24px] font-bold">{result.title}</h2>
          <p className="mb-5 mt-2">{result.items.length} {result.items.length === 1 ? 'story' : 'stories'}</p>
          <div className="grid gap-5 @min-[650px]:grid-cols-2 @min-[950px]:grid-cols-3">{result.items.map(post => <Thumbnail key={post.slug} post={post} open={open} filter={filter} />)}</div>
          {!result.items.length && <p>No stories match your search.</p>}
        </main>
      ) : (
        <HomeContent open={open} filter={filter} now={now} popularLabel={strings.popular} posts={posts} />
      )}
      <footer className="bg-ink pt-7 pb-[92px] text-white">
        <div className={`${page} ${clearLanguageButton} flex flex-wrap items-center justify-between gap-5`}>
          <button onClick={goHome} className="font-heading text-[22px] font-bold">NEWSPHERE</button>
          <SocialLinks />
          <p className="text-[14px]">©️ {now.getFullYear()} Newsphere</p>
        </div>
        <nav aria-label="Site information" className={`${page} ${clearLanguageButton} mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-white/15 pt-4 text-[14px]`}>
          {POLICY_PAGES.map(item => <SiteLink key={item.path} href={item.path} className="hover:text-gold hover:underline">{item.label}</SiteLink>)}
        </nav>
      </footer>
    </div>
    <div className="fixed bottom-[max(16px,env(safe-area-inset-bottom))] left-[max(16px,env(safe-area-inset-left))] z-40 text-[#333] sm:bottom-[26px] sm:left-[24px]">
      {languageMenu && <div className="mb-1 grid min-w-[150px] bg-white shadow-lg">
        {languages.map(([code, name]) => <button key={code} onClick={() => { setLanguage(code); setLanguageMenu(false) }} aria-pressed={language === code} className={`min-h-[44px] px-3 text-left text-[14px] hover:bg-paper ${language === code ? 'font-bold' : ''}`}>{name}</button>)}
      </div>}
      <button aria-label="Choose interface language" aria-expanded={languageMenu} onClick={() => setLanguageMenu(!languageMenu)} className="flex min-h-[44px] items-center gap-2 rounded-[2px] bg-white px-3 text-[16px] font-bold shadow-[0_4px_14px_#0004] sm:min-h-[46px] sm:gap-[10px] sm:px-[15px] sm:text-[20px]">
        {language} <Icon name={languageMenu ? 'down' : 'up'} className="-ml-[3px] text-[11px] text-[#666]" />
      </button>
    </div>
    {scrolled && <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Back to top" className="fixed right-[max(16px,env(safe-area-inset-right))] bottom-[max(16px,env(safe-area-inset-bottom))] z-30 grid size-[44px] place-items-center bg-gold text-[20px] text-ink sm:right-[20px] sm:bottom-[40px] sm:size-[49px] sm:text-[22px]"><Icon name="up" /></button>}
  </div>
}
