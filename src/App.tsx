import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

const page = 'mx-auto w-[calc(100%-32px)] max-w-[1270px] @min-[800px]:w-[calc(100%-50px)]'

type Post = {
  title: string
  slug: string
  tags: string[]
  image: string
  format?: string
  url?: string
  description?: string
  source?: string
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

function Picture({ file, alt = '', className = '', external }: { file: string; alt?: string; className?: string; external?: boolean }) {
  const [failed, setFailed] = useState(false)
  if (failed || !file) return <span role={alt ? 'img' : undefined} aria-label={alt || undefined} className={`block bg-[#3d3d3d] ${className}`} />
  const src = external || file.startsWith('http') ? file : file
  return <img className={`block object-cover ${className}`} src={src} alt={alt} onError={() => setFailed(true)} />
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

function Meta({ now, source }: { now: Date; source?: string }) {
  return <div className="mt-[10px] flex flex-wrap gap-x-[11px] text-[12px] leading-5">
    <span><Icon name="clock" /> Just now</span>
    {source && <span><Icon name="edit" /> {source}</span>}
  </div>
}

type PostProps = { post: Post; open: OpenPost; filter: Filter }
function Headline({ post, open, className = '' }: Pick<PostProps, 'post' | 'open'> & { className?: string }) {
  return <h3 className={`font-heading leading-[1.3] font-bold ${className}`}><button className="text-left hover:underline" onClick={() => open(post)}>{post.title}</button></h3>
}

function Thumbnail({ post, open, filter, dark, compact, rank, height = 'h-[100px]' }: PostProps & { dark?: boolean; compact?: boolean; rank?: number; height?: string }) {
  return <article className={`flex min-w-0 ${rank ? 'items-center gap-[15px] bg-[#222] px-[10px]' : dark ? 'bg-[#272727]' : 'bg-white'}`}>
    {rank ? <button type="button" onClick={() => open(post)} aria-label={`Open story ${rank}: ${post.title}`} className="grid h-[34px] w-[29px] shrink-0 place-items-center bg-gold text-[16px] font-bold text-ink">{rank}</button>
      : <button type="button" onClick={() => open(post)} aria-label={`Open: ${post.title}`} className={`block w-1/4 shrink-0 self-stretch ${height}`}><Picture key={post.image} file={post.image} external className="h-full w-full" /></button>}
    <div className={`flex min-w-0 flex-1 flex-col justify-center py-[9px] ${rank ? 'min-h-[100px] pr-[8px]' : 'px-[15px]'}`}>
      <Categories post={post} filter={filter} dark={dark} compact={compact} />
      <Headline post={post} open={open} className="text-[14px]" />
    </div>
  </article>
}

function Photo({ post, open, className }: Pick<PostProps, 'post' | 'open'> & { className: string }) {
  return <button onClick={() => open(post)} aria-label={`Open: ${post.title}`} className={`relative block w-full overflow-hidden bg-[#3d3d3d] text-white ${className}`}>
    <Picture key={post.image} file={post.image} external className="h-full w-full" />
  </button>
}

function FeatureCard({ post, open, filter, now, variant = 'grid' }: PostProps & { now: Date; variant?: 'hero' | 'grid' | 'carousel' | 'row' }) {
  const hero = variant === 'hero'
  const row = variant === 'row'
  const carousel = variant === 'carousel'
  return <article className={`min-w-0 ${hero ? 'bg-[#222] text-white' : 'bg-white'} ${row ? 'grid @min-[650px]:grid-cols-[49.15%_1fr]' : ''}`}>
    <Photo post={post} open={open} className={hero ? 'aspect-[1.255] @max-[520px]:aspect-video' : row ? 'h-[260px] @min-[650px]:h-[300px]' : carousel ? 'h-[180px]' : 'h-[280px] @max-[600px]:h-[220px]'} />
    <div className={`flex min-w-0 flex-col justify-center ${row ? 'p-[20px] @min-[650px]:py-[25px] @min-[650px]:pr-[15px] @min-[650px]:pl-[30px]' : 'px-[15px] pt-[18px] pb-[17px]'}`}>
      <Categories post={post} filter={filter} dark={hero} compact={hero} />
      <Headline post={post} open={open} className={`${carousel ? 'text-[16px]' : 'text-[22px]'} ${carousel || hero ? '' : 'mt-[2px]'}`} />
      <Meta now={now} source={post.source} />
      {row && <p className="mt-5 leading-6 text-[#414141]">{post.description || ''}</p>}
    </div>
  </article>
}

const tabs = [{ label: 'Latest', icon: 'clock', items: [0, 1, 2, 3, 4] }, { label: 'Popular', icon: 'fire', items: [10, 0, 1, 2, 3] }, { label: 'Trending', icon: 'bolt', items: [3, 4, 0, 2, 1] }] as const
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
      {tabs[selected].items.map(index => posts[index] && <Thumbnail key={posts[index].slug || index} post={posts[index]} filter={filter} open={open} dark={dark} compact={dark} height={dark ? 'h-[90px]' : 'h-[100px]'} />)}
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

const tags = ['News', 'Business', 'World', 'Science', 'Health', 'Sport', 'Stories']

function SliderControls({ onStep, className = '' }: { onStep: (direction: number) => void; className?: string }) {
  return <div className={`flex gap-1 ${className}`}>
    <button onClick={() => onStep(-1)} aria-label="Previous story" className="grid size-9 place-items-center bg-ink text-[13px] text-white hover:bg-gold hover:text-ink"><Icon name="left" /></button>
    <button onClick={() => onStep(1)} aria-label="Next story" className="grid size-9 place-items-center bg-ink text-[13px] text-white hover:bg-gold hover:text-ink"><Icon name="right" /></button>
  </div>
}

function HomeContent({ open, filter, now, popularLabel, posts }: { open: OpenPost; filter: Filter; now: Date; popularLabel: string; posts: Post[] }) {
  const [hero, setHero] = useState(0)
  const [carousel, setCarousel] = useState(0)
  const [slider, setSlider] = useState(0)
  const tickerPosts = [0, 1, 2, 3, 4].filter(i => posts[i])
  const wrap = (index: number) => posts.length ? (index + posts.length) % posts.length : 0
  const activeSlide = posts[slider] || posts[0]

  return <>
    <div className="bg-paper">
      <div className={`${page} flex min-w-0`}>
        <div className="min-h-[45px] shrink-0 bg-[#b50000] px-[14px] flex items-center text-[14px] font-bold text-white">EXCLUSIVE</div>
        <div className="min-w-0 flex-1 overflow-hidden">
          <div className="ticker-track flex items-center gap-x-[49px] py-0">
            {[...tickerPosts, ...tickerPosts].map((index, i) => posts[index] && (
              <button key={i} className="flex min-h-[45px] shrink-0 items-center gap-[5px] text-[14px] font-bold hover:underline" onClick={() => open(posts[index])}>
                <span className="relative grid size-[30px] shrink-0 place-items-center overflow-hidden rounded-full text-white">
                  <Picture file={posts[index].image} external className="absolute inset-0 size-full brightness-[.66]" />
                  <span className="relative text-[16px]">{(index % 5) + 1}</span>
                </span>
                {posts[index].title}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
    <section id="headlines" aria-label="Top stories" className="bg-[#121212] text-white">
      <div className={`${page} grid gap-5 pt-[30px] pb-[15px] @min-[740px]:grid-cols-2 @min-[1000px]:grid-cols-[324fr_496fr_410fr]`}>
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
    <main className={`${page} pt-[52px] pb-[40px]`}>
      <section id="featured" className="mb-[50px]">
        <SectionTitle center>Featured Story</SectionTitle>
        <div className="grid gap-5 @min-[630px]:grid-cols-2 @min-[1000px]:grid-cols-3">
          {posts.slice(0, 6).map(post => <Thumbnail key={post.slug} post={post} open={open} filter={filter} compact />)}
        </div>
      </section>
      <div className="grid items-start gap-5 @min-[940px]:grid-cols-[879fr_371fr]">
        <div className="min-w-0">
          <section id="carousel" className="group mb-[22px]">
            <SectionTitle tools={<SliderControls className="opacity-100 @min-[1000px]:opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" onStep={step => setCarousel(wrap(carousel + step))} />}>Posts Carousel</SectionTitle>
            <div className="grid gap-5 @min-[540px]:grid-cols-2 @min-[780px]:grid-cols-3">
              {[0, 1, 2].map((index) => posts[wrap(carousel + index)] && <div key={index} className={`min-w-0 ${index === 1 ? 'hidden @min-[540px]:block' : index === 2 ? 'hidden @min-[780px]:block' : ''}`}><FeatureCard variant="carousel" post={posts[wrap(carousel + index)]} open={open} filter={filter} now={now} /></div>)}
            </div>
          </section>
          <section id="posts-list" className="mb-[22px]">
            <SectionTitle>Latest Posts</SectionTitle>
            <div className="grid gap-5 @min-[620px]:grid-cols-2">
              {posts.slice(0, 10).map(post => <Thumbnail key={post.slug} post={post} open={open} filter={filter} />)}
            </div>
          </section>
          <section id="slider" className="group">
            <SectionTitle>Featured Slider</SectionTitle>
            {activeSlide && <div className="relative aspect-[1.675] min-h-[300px] overflow-hidden bg-ink text-white">
              <button className="absolute inset-0 w-full" onClick={() => open(activeSlide)} aria-label={`Open: ${activeSlide.title}`}>
                <Picture key={activeSlide.image} file={activeSlide.image} external className="size-full" />
                <span className="absolute inset-0 bg-linear-to-t from-black/85 via-transparent to-transparent" />
              </button>
              <div className="pointer-events-none absolute inset-x-[25px] bottom-[25px] [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
                <Categories post={activeSlide} filter={filter} />
                <Headline post={activeSlide} open={open} className="mt-2 text-[23px] @min-[780px]:text-[32px]" /><Meta now={now} source={activeSlide.source} />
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

export default function App() {
  const [search, setSearch] = useState(false)
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<{ title: string; items: Post[] } | null>(null)
  const [article, setArticle] = useState<Post | null>(null)
  const [languageMenu, setLanguageMenu] = useState(false)
  const [language, setLanguage] = useState<keyof typeof interfaceText>('EN')
  const [scrolled, setScrolled] = useState(false)
  const [posts, setPosts] = useState<Post[]>([])
  const [newsStatus, setNewsStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [reloadKey, setReloadKey] = useState(0)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement | null>(null)
  const resultsTitle = useRef<HTMLHeadingElement | null>(null)
  const nav = useRef<HTMLElement | null>(null)
  const now = new Date()
  const strings = interfaceText[language]

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 25000)
    let cancelled = false
    async function loadNews() {
      setNewsStatus('loading')
      try {
        const res = await fetch('/api/rewrite-news', { signal: controller.signal })
        if (!res.ok) throw new Error('Rewrite endpoint failed')
        const data = await res.json()
        if (cancelled) return
        if (!Array.isArray(data) || !data.length) {
          setNewsStatus('error')
          return
        }

        const mapped: Post[] = data.map((a: any, i: number) => ({
          title: a.title,
          slug: a.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + i,
          tags: a.source ? [a.source] : ['News'],
          image: a.image || `https://picsum.photos/seed/${encodeURIComponent(a.title || i)}/800/450`,
          url: a.url,
          description: a.rewritten || '',
          source: a.source || '',
        }))

        if (mapped.length) {
          setPosts(mapped)
          setNewsStatus('ready')
        } else {
          setNewsStatus('error')
        }
      } catch (err) {
        console.error('Failed to load rewritten news:', err)
        if (!cancelled) setNewsStatus('error')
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
  }, [reloadKey])

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 180)
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])
  useEffect(() => {
    if (article && !dialog.current?.open) dialog.current?.showModal()
    else if (!article && dialog.current?.open) dialog.current.close()
  }, [article])
  useEffect(() => { if (result) resultsTitle.current?.focus() }, [result])
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => { if (event.target instanceof Node && !nav.current?.contains(event.target)) { setSearch(false); setCategoriesOpen(false) } }
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setSearch(false); setLanguageMenu(false); setCategoriesOpen(false) } }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeOnEscape) }
  }, [])
  const filter: Filter = tag => {
    setResult({ title: tag, items: posts.filter(post => post.tags.some(x => x.toLowerCase().includes(tag.toLowerCase())) || post.title.toLowerCase().includes(tag.toLowerCase())) })
    setCategoriesOpen(false)
  }
  const open: OpenPost = post => { setArticle(post) }
  const onSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const term = query.trim()
    if (!term) return
    setSearch(false)
    setResult({ title: `Search results for “${term}”`, items: posts.filter(post => `${post.title} ${post.tags.join(' ')} ${post.description || ''}`.toLowerCase().includes(term.toLowerCase())) })
  }
  const goHome = () => { setResult(null); setCategoriesOpen(false); window.scrollTo(0, 0) }

  return <div className="min-h-screen bg-paper">
    <div id="top" className="@container mx-auto min-h-screen">
      <header className="bg-ink text-white">
        <div className={`${page} flex min-h-[43px] items-center justify-between gap-2`}>
          <div className="flex items-center gap-[15px]">
            <time className="text-[14px] font-medium @min-[650px]:text-[16px]">{now.toLocaleDateString(language === 'EN' ? 'en-US' : language.toLowerCase(), { month: 'long', day: 'numeric', year: 'numeric' })}</time>
          </div>
          <div className="hidden @min-[540px]:block"><SocialLinks /></div>
        </div>
        <div className="bg-[#1a1a1a] bg-[linear-gradient(#000a,#000a),url('/masthead.svg')] bg-cover bg-[center_30%] h-[140px] @min-[740px]:h-[180px] flex items-center">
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

          <button aria-label={strings.search} aria-expanded={search} onClick={() => setSearch(!search)} className="ml-auto grid min-h-[50px] w-[32px] place-items-center hover:text-gold"><Icon name="search" /></button>
          {search && <form onSubmit={onSearch} className="absolute top-full right-0 z-30 flex w-[min(320px,100%)] border-t-2 border-gold bg-ink p-2 shadow-xl">
            <input autoFocus value={query} onChange={event => setQuery(event.target.value)} type="search" required aria-label={strings.search} placeholder={`${strings.search}…`} className="min-w-0 flex-1 bg-white px-3 text-ink" />
            <button className="min-h-[44px] bg-gold px-4 font-bold text-ink">{strings.search}</button>
          </form>}
        </nav>
      </header>
      {posts.length === 0 ? (
        <main className={`${page} min-h-[60vh] py-20 text-center`}>
          {newsStatus === 'loading' ? (
            <p>Loading latest stories…</p>
          ) : (
            <div role="status">
              <p>No stories right now, please try again shortly.</p>
              <button onClick={() => setReloadKey(key => key + 1)} className="mt-5 inline-flex min-h-[44px] items-center bg-gold px-4 font-bold text-ink">Try again</button>
            </div>
          )}
        </main>
      ) : result ? (
        <main className={`${page} min-h-[55vh] py-8`}>
          <button onClick={goHome} className="mb-3 min-h-[44px] font-bold hover:underline"><Icon name="left" className="mr-2 text-[12px]" />Back to homepage</button>
          <h2 ref={resultsTitle} tabIndex={-1} className="border-b-2 border-gold pb-2 font-heading text-[24px] font-bold">{result.title}</h2>
          <p className="mb-5 mt-2">{result.items.length} {result.items.length === 1 ? 'story' : 'stories'}</p>
          <div className="grid gap-5 @min-[650px]:grid-cols-2 @min-[950px]:grid-cols-3">{result.items.map(post => <Thumbnail key={post.slug} post={post} open={open} filter={filter} />)}</div>
          {!result.items.length && <p>No stories match your search.</p>}
        </main>
      ) : (
        <HomeContent open={open} filter={filter} now={now} popularLabel={strings.popular} posts={posts} />
      )}
      <footer className="bg-ink py-7 text-white">
        <div className={`${page} flex flex-wrap items-center justify-between gap-5`}>
          <button onClick={goHome} className="font-heading text-[22px] font-bold">NEWSPHERE</button>
          <SocialLinks />
          <p className="text-[14px]">©️ {now.getFullYear()} Newsphere</p>
        </div>
      </footer>
    </div>
    <div className="fixed bottom-[26px] left-[24px] z-40 text-[#333]">
      {languageMenu && <div className="mb-1 grid min-w-[150px] bg-white shadow-lg">
        {languages.map(([code, name]) => <button key={code} onClick={() => { setLanguage(code); setLanguageMenu(false) }} aria-pressed={language === code} className={`min-h-[44px] px-3 text-left text-[14px] hover:bg-paper ${language === code ? 'font-bold' : ''}`}>{name}</button>)}
      </div>}
      <button aria-label="Choose interface language" aria-expanded={languageMenu} onClick={() => setLanguageMenu(!languageMenu)} className="flex min-h-[46px] items-center gap-[10px] rounded-[2px] bg-white px-[15px] text-[20px] font-bold shadow-[0_4px_14px_#0004]">
        {language} <Icon name={languageMenu ? 'down' : 'up'} className="-ml-[3px] text-[11px] text-[#666]" />
      </button>
    </div>
    {scrolled && <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Back to top" className="fixed right-[20px] bottom-[40px] z-30 grid size-[49px] place-items-center bg-gold text-[22px] text-ink"><Icon name="up" /></button>}
    <dialog ref={dialog} onClose={() => setArticle(null)} aria-labelledby="article-title" onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }} className="fixed inset-0 m-auto max-h-[90dvh] w-[min(720px,calc(100%-32px))] overflow-y-auto bg-white p-0 text-ink shadow-xl backdrop:bg-black/70">
      {article && <article className="relative">
        <button aria-label="Close article" onClick={() => dialog.current?.close()} className="absolute top-3 right-3 z-10 grid size-11 place-items-center bg-white text-[20px] shadow-sm"><Icon name="close" /></button>
        {article.image && <Picture key={article.image} file={article.image} external className="aspect-video w-full" />}
        <div className="p-6">
          <Categories post={article} filter={tag => { dialog.current?.close(); filter(tag) }} />
          <h2 id="article-title" className="font-heading text-[26px] leading-tight font-bold">{article.title}</h2>
          <Meta now={now} source={article.source} />
          <p className="my-5">{article.description || ''}</p>
          {article.url && (
            <a href={article.url} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center bg-gold px-4 font-bold">Read full story <Icon name="right" className="ml-2 text-[12px]" /></a>
          )}
        </div>
      </article>}
    </dialog>
  </div>
}