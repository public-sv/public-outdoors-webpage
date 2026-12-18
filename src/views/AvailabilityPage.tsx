import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react'
import Lenis from 'lenis'
import { useSearchParams } from 'react-router-dom'
import { gsap, ScrollTrigger, useGSAP } from '../animation/gsap'
import { prefersReducedMotion } from '../animation/motion'
import { AvailabilityCatalogModal, type AvailabilityCatalogModalContext } from '../components/AvailabilityCatalogModal'
import { DigitalMediaGallery } from '../components/DigitalMediaGallery'
import { SiteFooter } from '../components/SiteFooter'
import {
  availableMediaCategories,
  type AvailabilityCatalog,
} from '../data/availability'
import { usePageTone } from '../hooks/usePageTone'

interface AvailabilityPageProps {
  catalog: AvailabilityCatalog
  onContact: () => void
  onOpenSelection: () => void
  selectedSpaceKeys: Set<string>
  quantities: Record<string, number>
  onSelectedSpaceKeysChange: (next: Set<string>) => void
  onQuantityChange: (key: string, quantity: number) => void
}

type MediaType = 'fijo' | 'digital'
type ExplorerView = 'locations' | 'categories'

function mobileCarouselLeft(carousel: HTMLDivElement, index: number) {
  const slides = carousel.querySelectorAll<HTMLElement>(
    '.availability-explorer__image-slide',
  )
  const slide = slides[index]
  if (!slide) return 0

  const centeredLeft = slide.offsetLeft - (carousel.clientWidth - slide.offsetWidth) / 2
  return Math.max(0, Math.min(carousel.scrollWidth - carousel.clientWidth, centeredLeft))
}

export function AvailabilityPage({
  catalog,
  onContact,
  onOpenSelection,
  selectedSpaceKeys,
  quantities,
  onSelectedSpaceKeysChange,
  onQuantityChange,
}: AvailabilityPageProps) {
  usePageTone('#07080b', false)
  const page = useRef<HTMLElement>(null)
  const explorerStory = useRef<HTMLDivElement>(null)
  const explorerStage = useRef<HTMLElement>(null)
  const direction = useRef(1)
  const mobileCarousel = useRef<HTMLDivElement>(null)
  const carouselFrame = useRef<number | null>(null)
  const mobileCarouselTarget = useRef<number | null>(null)
  const hasRenderedLocation = useRef(false)
  const activeIndexRef = useRef(0)
  const scrollTarget = useRef<number | null>(null)
  const lenis = useRef<Lenis | null>(null)
  const inventoryList = useRef<HTMLUListElement>(null)
  const locationButtons = useRef<Array<HTMLButtonElement | null>>([])
  const previousButtonTops = useRef<number[]>([])
  const transitioningTitles = useRef<{
    outgoing: HTMLElement | null
    incoming: HTMLElement | null
  } | null>(null)
  const [mediaType, setMediaType] = useState<MediaType>('fijo')
  const [explorerView, setExplorerView] = useState<ExplorerView>('locations')
  const [activeIndex, setActiveIndex] = useState(0)
  const [showInventoryScrollCue, setShowInventoryScrollCue] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()
  const [catalogOrigin, setCatalogOrigin] = useState<{
    key: string
    origin: NonNullable<AvailabilityCatalogModalContext['origin']>
  } | null>(null)
  const availableLocations = useMemo(() => catalog.locations.map((location) => ({
    id: location.id,
    name: location.name,
    shortName: location.city,
    region: location.city,
    image: location.cover_image.url,
    imageAlt: location.cover_image.alt,
    media: location.spaces.map((space) => ({
      id: space.id,
      name: space.name,
      available: space.available,
      category: space.category,
    })),
  })), [catalog.locations])
  const explorerItems =
    explorerView === 'locations' ? availableLocations : availableMediaCategories
  const activeLocation = availableLocations[activeIndex] ?? availableLocations[0]
  const activeCategory =
    availableMediaCategories[activeIndex] ?? availableMediaCategories[0]
  const activeImage =
    explorerView === 'locations' ? activeLocation.image : activeCategory.image
  const activeImageAlt =
    explorerView === 'locations'
      ? activeLocation.imageAlt
      : activeCategory.imageAlt
  const inventoryMedia = (
    explorerView === 'locations'
      ? activeLocation.media.map((medium) => ({
          ...medium,
          locationId: activeLocation.id,
          locationName: activeLocation.name,
        }))
      : availableLocations.flatMap((location) =>
          location.media
            .filter((medium) => medium.category === activeCategory.id)
            .map((medium) => ({
              ...medium,
              locationId: location.id,
              locationName: location.name,
            })),
        )
  ).sort((first, second) => second.available - first.available)

  const catalogMode = searchParams.get('catalog')
  const catalogLocationId = searchParams.get('location')
  const catalogTypeId = searchParams.get('type')
  const catalogSpaceId = searchParams.get('space')
  const catalogModal = useMemo<AvailabilityCatalogModalContext | null>(() => {
    if (
      catalogMode === 'location' &&
      catalogLocationId &&
      catalog.locations.some((location) => location.id === catalogLocationId)
    ) {
      const key = `locations:${catalogLocationId}`
      return {
        view: 'locations',
        itemId: catalogLocationId,
        origin: catalogOrigin?.key === key ? catalogOrigin.origin : undefined,
      } satisfies AvailabilityCatalogModalContext
    }

    if (
      catalogMode === 'media-type' &&
      catalogTypeId &&
      availableMediaCategories.some((category) => category.id === catalogTypeId)
    ) {
      const key = `categories:${catalogTypeId}`
      return {
        view: 'categories',
        itemId: catalogTypeId,
        origin: catalogOrigin?.key === key ? catalogOrigin.origin : undefined,
      } satisfies AvailabilityCatalogModalContext
    }

    return null
  }, [
    catalog.locations,
    catalogLocationId,
    catalogMode,
    catalogOrigin,
    catalogTypeId,
  ])
  const detailKey = catalogModal && catalogSpaceId && catalogLocationId
    ? `${catalogLocationId}:${catalogSpaceId}`
    : null

  const openCatalogModal = (
    event: React.MouseEvent<HTMLButtonElement>,
    requestedItemId?: string,
  ) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const itemId = requestedItemId
      ?? (explorerView === 'locations' ? activeLocation.id : activeCategory.id)
    const key = `${explorerView}:${itemId}`
    const next = new URLSearchParams(searchParams)

    next.set('catalog', explorerView === 'locations' ? 'location' : 'media-type')
    next.delete('location')
    next.delete('type')
    next.delete('space')
    next.set(explorerView === 'locations' ? 'location' : 'type', itemId)
    setCatalogOrigin({
      key,
      origin: {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
      },
    })
    setSearchParams(next)
  }

  const openInventoryMedium = (
    event: React.MouseEvent<HTMLButtonElement>,
    locationId: string,
    spaceId: string,
  ) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const isCategoryView = explorerView === 'categories'
    const key = isCategoryView
      ? `categories:${activeCategory.id}`
      : `locations:${locationId}`
    const next = new URLSearchParams(searchParams)

    next.set('catalog', isCategoryView ? 'media-type' : 'location')
    next.set('location', locationId)
    next.set('space', spaceId)
    if (isCategoryView) next.set('type', activeCategory.id)
    else next.delete('type')
    setCatalogOrigin({
      key,
      origin: {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
      },
    })
    setSearchParams(next)
  }

  const closeCatalogModal = useCallback(() => {
    const next = new URLSearchParams(searchParams)
    next.delete('catalog')
    next.delete('location')
    next.delete('type')
    next.delete('space')
    setCatalogOrigin(null)
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  const setCatalogDetail = useCallback((nextKey: string | null) => {
    const next = new URLSearchParams(searchParams)

    if (!nextKey) {
      next.delete('space')
      if (next.get('catalog') === 'media-type') next.delete('location')
      setSearchParams(next, { replace: true })
      return
    }

    const separator = nextKey.indexOf(':')
    if (separator < 1) return
    next.set('location', nextKey.slice(0, separator))
    next.set('space', nextKey.slice(separator + 1))
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  useEffect(() => {
    const smoothScroll = lenis.current
    if (!catalogModal || !smoothScroll) return

    smoothScroll.stop()
    return () => smoothScroll.start()
  }, [catalogModal])

  const selectMediaType = useCallback((nextType: MediaType) => {
    if (nextType === mediaType) return

    setMediaType(nextType)
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        mobileCarousel.current?.scrollTo({ left: 0, behavior: 'auto' })
        explorerStory.current?.scrollIntoView({
          behavior: 'auto',
          block: 'start',
        })
      })
    })
  }, [mediaType])

  const scrollToExplorer = useCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    const target = explorerStory.current
    if (!target) return

    window.history.replaceState(window.history.state, '', '#explorar')
    if (!prefersReducedMotion() && lenis.current) {
      lenis.current.scrollTo(target, {
        duration: 1.05,
        easing: (progress) => 1 - Math.pow(1 - progress, 4),
      })
      return
    }

    target.scrollIntoView({ behavior: 'auto', block: 'start' })
  }, [])

  const selectExplorerView = useCallback((nextView: ExplorerView) => {
    if (nextView === explorerView) return

    activeIndexRef.current = 0
    scrollTarget.current = null
    mobileCarouselTarget.current = null
    setActiveIndex(0)
    setExplorerView(nextView)

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        mobileCarousel.current?.scrollTo({ left: 0, behavior: 'auto' })
        explorerStory.current?.scrollIntoView({
          behavior: 'auto',
          block: 'start',
        })
      })
    })
  }, [explorerView])

  const activateExplorerItem = useCallback((nextIndex: number) => {
    const boundedIndex = Math.max(
      0,
      Math.min(explorerItems.length - 1, nextIndex),
    )

    if (boundedIndex === activeIndexRef.current) return

    if (
      !prefersReducedMotion() &&
      !window.matchMedia('(max-width: 900px)').matches
    ) {
      previousButtonTops.current = locationButtons.current.map(
        (button) => button?.getBoundingClientRect().top ?? 0,
      )
      transitioningTitles.current = {
        outgoing:
          locationButtons.current[activeIndexRef.current]?.querySelector(
            'strong',
          ) ?? null,
        incoming:
          locationButtons.current[boundedIndex]?.querySelector('strong') ?? null,
      }
    }

    direction.current = boundedIndex > activeIndexRef.current ? 1 : -1
    activeIndexRef.current = boundedIndex
    setActiveIndex(boundedIndex)
  }, [explorerItems.length])

  const syncNativeCarousel = useCallback((carousel: HTMLDivElement) => {
    if (carouselFrame.current !== null) {
      cancelAnimationFrame(carouselFrame.current)
    }

    carouselFrame.current = requestAnimationFrame(() => {
      const slideWidth = carousel.clientWidth
      if (slideWidth === 0) {
        carouselFrame.current = null
        return
      }

      const programmaticTarget = mobileCarouselTarget.current
      if (programmaticTarget !== null) {
        const targetLeft = mobileCarouselLeft(carousel, programmaticTarget)
        const arrivalThreshold = Math.max(2, slideWidth * .01)
        if (Math.abs(carousel.scrollLeft - targetLeft) <= arrivalThreshold) {
          mobileCarouselTarget.current = null
        }
        carouselFrame.current = null
        return
      }

      const carouselCenter = carousel.scrollLeft + slideWidth / 2
      const slides = Array.from(
        carousel.querySelectorAll<HTMLElement>('.availability-explorer__image-slide'),
      )
      const nextIndex = slides.reduce((closestIndex, slide, index) => {
        const slideCenter = slide.offsetLeft + slide.offsetWidth / 2
        const closest = slides[closestIndex]
        const closestCenter = closest.offsetLeft + closest.offsetWidth / 2
        return Math.abs(slideCenter - carouselCenter)
          < Math.abs(closestCenter - carouselCenter)
          ? index
          : closestIndex
      }, 0)

      carouselFrame.current = null
      activateExplorerItem(nextIndex)
    })
  }, [activateExplorerItem])

  useEffect(() => () => {
    if (carouselFrame.current !== null) {
      cancelAnimationFrame(carouselFrame.current)
    }
  }, [])

  const goToExplorerItem = useCallback(
    (nextIndex: number) => {
      const boundedIndex = Math.max(
        0,
        Math.min(explorerItems.length - 1, nextIndex),
      )

      if (window.matchMedia('(max-width: 900px)').matches) {
        if (carouselFrame.current !== null) {
          cancelAnimationFrame(carouselFrame.current)
          carouselFrame.current = null
        }
        mobileCarouselTarget.current = boundedIndex
        activateExplorerItem(boundedIndex)
        const carousel = mobileCarousel.current
        carousel?.scrollTo({
          left: carousel ? mobileCarouselLeft(carousel, boundedIndex) : 0,
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        })
        return
      }

      if (!window.matchMedia('(min-width: 1101px)').matches) {
        activateExplorerItem(boundedIndex)
        return
      }
      const story = explorerStory.current
      if (!story) return
      const stageHeight = explorerStage.current?.getBoundingClientRect().height
      const stepDistance = (stageHeight || window.innerHeight) * 0.85

      scrollTarget.current = boundedIndex
      activateExplorerItem(boundedIndex)
      const destination =
        story.getBoundingClientRect().top +
        window.scrollY +
        boundedIndex * stepDistance

      if (prefersReducedMotion() || !lenis.current) {
        window.scrollTo({ top: destination, behavior: 'auto' })
        scrollTarget.current = null
      } else {
        lenis.current.scrollTo(destination, {
          duration: 1.05,
          easing: (progress) => 1 - Math.pow(1 - progress, 4),
          lock: true,
          force: true,
          onComplete: () => {
            scrollTarget.current = null
          },
        })
      }
    },
    [activateExplorerItem, explorerItems.length],
  )

  useEffect(() => {
    // Catalog refreshes can arrive after the user starts scrolling, so this
    // reset must remain independent from the image-preload dependencies.
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  useEffect(() => {
    if (window.matchMedia('(max-width: 900px)').matches) return

    availableLocations.forEach((location) => {
      const image = new Image()
      image.src = location.image
    })

    availableMediaCategories.forEach((category) => {
      const image = new Image()
      image.src = category.image
    })
  }, [availableLocations])

  useEffect(() => {
    const navigateWithKeyboard = (event: KeyboardEvent) => {
      if (mediaType !== 'fijo') return

      const target = event.target as HTMLElement | null
      if (
        target?.matches('input, textarea, select') ||
        target?.closest('.site-nav') ||
        target?.closest('.availability-explorer__switcher')
      ) {
        return
      }

      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault()
        goToExplorerItem(activeIndexRef.current - 1)
      }

      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault()
        goToExplorerItem(activeIndexRef.current + 1)
      }
    }

    window.addEventListener('keydown', navigateWithKeyboard)
    return () => window.removeEventListener('keydown', navigateWithKeyboard)
  }, [goToExplorerItem, mediaType])

  useEffect(() => {
    const list = inventoryList.current
    if (!list) return

    list.scrollTop = 0

    const updateScrollCue = () => {
      const hasMoreBelow =
        list.scrollHeight - list.scrollTop - list.clientHeight > 3
      setShowInventoryScrollCue(hasMoreBelow)
    }

    const frame = requestAnimationFrame(updateScrollCue)
    const resizeObserver = new ResizeObserver(updateScrollCue)
    resizeObserver.observe(list)
    list.addEventListener('scroll', updateScrollCue, { passive: true })

    return () => {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      list.removeEventListener('scroll', updateScrollCue)
    }
  }, [activeIndex, explorerView, mediaType])

  useGSAP(
    () => {
      const media = gsap.matchMedia()

      media.add(
        '(min-width: 901px) and (prefers-reduced-motion: no-preference)',
        () => {
          const orbs = gsap.utils.toArray<HTMLElement>('.availability-page__orb')
          const paths = [
            [
              { xPercent: 22, yPercent: 18, scaleX: 1.12, scaleY: 0.92, rotation: 10, opacity: 0.2, duration: 15 },
              { xPercent: 46, yPercent: 4, scaleX: 0.9, scaleY: 1.16, rotation: -12, opacity: 0.14, duration: 17 },
              { xPercent: 16, yPercent: 38, scaleX: 1.08, scaleY: 0.96, rotation: 17, opacity: 0.19, duration: 16 },
              { xPercent: 0, yPercent: 0, scaleX: 1, scaleY: 1, rotation: 0, opacity: 0.18, duration: 15 },
            ],
            [
              { xPercent: -18, yPercent: 32, scaleX: 0.94, scaleY: 1.13, rotation: -14, opacity: 0.2, duration: 18 },
              { xPercent: -38, yPercent: 8, scaleX: 1.14, scaleY: 0.9, rotation: 12, opacity: 0.13, duration: 16 },
              { xPercent: -12, yPercent: 48, scaleX: 0.92, scaleY: 1.1, rotation: -8, opacity: 0.18, duration: 19 },
              { xPercent: 0, yPercent: 0, scaleX: 1, scaleY: 1, rotation: 0, opacity: 0.18, duration: 17 },
            ],
            [
              { xPercent: 24, yPercent: -28, scaleX: 1.16, scaleY: 0.9, rotation: 13, opacity: 0.19, duration: 17 },
              { xPercent: -22, yPercent: -44, scaleX: 0.91, scaleY: 1.14, rotation: -16, opacity: 0.13, duration: 19 },
              { xPercent: 14, yPercent: -14, scaleX: 1.08, scaleY: 0.96, rotation: 9, opacity: 0.17, duration: 16 },
              { xPercent: 0, yPercent: 0, scaleX: 1, scaleY: 1, rotation: 0, opacity: 0.18, duration: 18 },
            ],
          ]

          const timelines = orbs.map((orb, index) => {
            const timeline = gsap.timeline({ repeat: -1 })

            gsap.set(orb, {
              force3D: true,
              transformOrigin: '50% 50%',
            })

            paths[index].forEach((point) => {
              timeline.to(orb, {
                ...point,
                ease: 'sine.inOut',
                force3D: true,
              })
            })

            return timeline
          })

          const syncWithPageVisibility = () => {
            timelines.forEach((timeline) => {
              if (document.hidden) {
                timeline.pause()
              } else {
                timeline.resume()
              }
            })
          }

          document.addEventListener('visibilitychange', syncWithPageVisibility)

          return () => {
            document.removeEventListener('visibilitychange', syncWithPageVisibility)
            timelines.forEach((timeline) => timeline.kill())
          }
        },
      )

      return () => media.revert()
    },
    { scope: page },
  )

  useGSAP(
    () => {
      const media = gsap.matchMedia()

      media.add('(min-width: 1101px)', () => {
        if (mediaType !== 'fijo') {
          requestAnimationFrame(() => ScrollTrigger.refresh())
          return
        }

        const smoothScroll = new Lenis({
          autoRaf: false,
          autoToggle: true,
          duration: 1.08,
          easing: (progress) => Math.min(1, 1.001 - Math.pow(2, -10 * progress)),
          smoothWheel: true,
          syncTouch: false,
          wheelMultiplier: 0.72,
          overscroll: true,
          prevent: (node) =>
            Boolean(node.closest([
              '.availability-explorer__media-list',
              '.availability-catalog-modal__panel',
              '.availability-space-detail__panel',
              '.availability-selection__panel',
            ].join(', '))),
        })
        lenis.current = smoothScroll

        const updateScrollTrigger = () => ScrollTrigger.update()
        const updateLenis = (time: number) => smoothScroll.raf(time * 1000)

        smoothScroll.on('scroll', updateScrollTrigger)
        gsap.ticker.add(updateLenis)
        gsap.ticker.lagSmoothing(0)

        const trigger = ScrollTrigger.create({
          trigger: explorerStory.current,
          pin: explorerStage.current,
          pinSpacing: true,
          invalidateOnRefresh: true,
          start: 'top top',
          end: () => {
            const stageHeight = explorerStage.current?.getBoundingClientRect().height
            return `+=${explorerItems.length * (stageHeight || window.innerHeight) * 0.85}`
          },
          onUpdate: (self) => {
            if (scrollTarget.current !== null) return

            const stageHeight = explorerStage.current?.getBoundingClientRect().height
            const stepDistance = (stageHeight || window.innerHeight) * 0.85
            const nextIndex = Math.min(
              explorerItems.length - 1,
              Math.max(0, Math.round((self.scroll() - self.start) / stepDistance)),
            )
            activateExplorerItem(nextIndex)
          },
        })

        requestAnimationFrame(() => ScrollTrigger.refresh())
        return () => {
          smoothScroll.off('scroll', updateScrollTrigger)
          gsap.ticker.remove(updateLenis)
          gsap.ticker.lagSmoothing(500, 33)
          smoothScroll.destroy()
          lenis.current = null
          trigger.kill()
        }
      })

      return () => media.revert()
    },
    {
      dependencies: [
        goToExplorerItem,
        mediaType,
        explorerView,
        explorerItems.length,
      ],
      scope: page,
      revertOnUpdate: true,
    },
  )

  useGSAP(
    () => {
      if (
        prefersReducedMotion() ||
        window.matchMedia('(max-width: 900px)').matches
      ) return

      const timeline = gsap
        .timeline()
        .from(
          '.availability-page__title-line > span',
          {
            yPercent: 140,
            duration: 1,
            stagger: 0.1,
            ease: 'power4.out',
          },
          0,
        )
        .from(
          '.availability-page__intro-footer > *',
          {
            autoAlpha: 0,
            y: 18,
            duration: 0.6,
            stagger: 0.1,
            ease: 'power3.out',
          },
          0.44,
        )

      return () => timeline.kill()
    },
    { scope: page },
  )

  useGSAP(
    () => {
      if (!hasRenderedLocation.current) {
        hasRenderedLocation.current = true
        return
      }

      const buttons = locationButtons.current.filter(
        (button): button is HTMLButtonElement => Boolean(button),
      )
      const previousTops = previousButtonTops.current
      const titles = transitioningTitles.current
      previousButtonTops.current = []
      transitioningTitles.current = null

      if (
        prefersReducedMotion() ||
        window.matchMedia('(max-width: 620px)').matches
      ) return

      const travel = direction.current
      const buttonTweens = buttons.flatMap((button, index) => {
        const previousTop = previousTops[index]
        if (previousTop === undefined) return []

        const offset = previousTop - button.getBoundingClientRect().top
        if (Math.abs(offset) < 0.5) return []

        return gsap.fromTo(
          button,
          { y: offset },
          {
            y: 0,
            duration: 0.42,
            ease: 'power3.out',
            overwrite: true,
            clearProps: 'transform',
          },
        )
      })

      const titleTimeline = gsap.timeline()

      if (titles?.outgoing) {
        titleTimeline.fromTo(
          titles.outgoing,
          { autoAlpha: 0 },
          {
            autoAlpha: 1,
            duration: 0.2,
            ease: 'power1.out',
            clearProps: 'opacity,visibility',
          },
          0.08,
        )
      }

      if (titles?.incoming) {
        titleTimeline.fromTo(
          titles.incoming,
          { autoAlpha: 0, y: 7 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.34,
            ease: 'power3.out',
            clearProps: 'opacity,visibility,transform',
          },
          0,
        )
      }

      const timeline = gsap
        .timeline()
        .fromTo(
          '.availability-explorer__image-frame--desktop .availability-explorer__image',
          { autoAlpha: 0.7, scale: 1.012 },
          {
            autoAlpha: 1,
            scale: 1,
            duration: 0.52,
            ease: 'power2.out',
          },
        )
        .fromTo(
          '.availability-explorer__medium',
          { autoAlpha: 0, x: travel * 16 },
          {
            autoAlpha: 1,
            x: 0,
            duration: 0.42,
            stagger: 0.035,
            ease: 'power2.out',
          },
          0.04,
        )

      return () => {
        buttonTweens.forEach((tween) => tween.kill())
        titleTimeline.kill()
        timeline.kill()
      }
    },
    {
      dependencies: [activeIndex, explorerView],
      scope: page,
      revertOnUpdate: true,
    },
  )

  return (
    <>
    <main className="availability-page" ref={page}>
      <div className="availability-page__orb availability-page__orb--red" aria-hidden="true" />
      <div className="availability-page__orb availability-page__orb--blue" aria-hidden="true" />
      <div className="availability-page__orb availability-page__orb--green" aria-hidden="true" />

      <div className="availability-page__shell">
        <header className="availability-page__intro">
          <h1 aria-label="El lugar de tu marca.">
            <span className="availability-page__title-line" aria-hidden="true">
              <span>El lugar</span>
            </span>
            <span className="availability-page__title-line" aria-hidden="true">
              <span>de tu marca.</span>
            </span>
          </h1>
          <div className="availability-page__intro-footer">
            <p className="availability-page__lede">
              <span>Espacios reales.</span>
              <span>Posibilidades extraordinarias.</span>
            </p>
            <a
              className="availability-page__explore"
              href="#explorar"
              onClick={scrollToExplorer}
            >
              <span>Explorar medios</span>
              <span aria-hidden="true">↓</span>
            </a>
          </div>
        </header>

        <div
          className={`availability-explorer__story availability-explorer__story--${mediaType}`}
          ref={explorerStory}
        >
          <section
            id="explorar"
            className={`availability-explorer availability-explorer--${mediaType}`}
            aria-label="Disponibilidad por tipo de medio"
            ref={explorerStage}
          >
          <div className="availability-explorer__tabs" role="tablist" aria-label="Tipo de medio">
            <button
              id="availability-tab-fijo"
              className={mediaType === 'fijo' ? 'is-active' : undefined}
              type="button"
              role="tab"
              aria-selected={mediaType === 'fijo'}
              aria-controls="availability-panel-fijo"
              onClick={() => selectMediaType('fijo')}
            >
              Fijo
            </button>
            <button
              id="availability-tab-digital"
              className={mediaType === 'digital' ? 'is-active' : undefined}
              type="button"
              role="tab"
              aria-selected={mediaType === 'digital'}
              aria-controls="availability-panel-digital"
              onClick={() => selectMediaType('digital')}
            >
              Digital
            </button>
          </div>

          {mediaType === 'fijo' ? (
          <div
            id="availability-panel-fijo"
            className="availability-explorer__fixed-panel"
            role="tabpanel"
            aria-labelledby="availability-tab-fijo"
          >
          <aside className="availability-explorer__locations">
            <div
              className="availability-explorer__switcher"
              role="group"
              aria-label="Organizar espacios por"
            >
              <button
                className={explorerView === 'locations' ? 'is-active' : undefined}
                type="button"
                aria-pressed={explorerView === 'locations'}
                onClick={() => selectExplorerView('locations')}
              >
                Ubicación
              </button>
              <button
                className={explorerView === 'categories' ? 'is-active' : undefined}
                type="button"
                aria-pressed={explorerView === 'categories'}
                onClick={() => selectExplorerView('categories')}
              >
                Tipo de medio
              </button>
            </div>

            <div className="availability-explorer__location-list">
              {explorerItems.map((item, index) => (
                <button
                  className={`availability-explorer__location${
                    index === activeIndex ? ' is-active' : ''
                  }`}
                  type="button"
                  aria-current={index === activeIndex ? 'true' : undefined}
                  ref={(button) => {
                    locationButtons.current[index] = button
                  }}
                  onClick={() => goToExplorerItem(index)}
                  key={item.id}
                >
                  <strong>{item.name}</strong>
                </button>
              ))}
            </div>
            <p className="availability-explorer__hint">
              {explorerView === 'locations'
                ? 'Explora nuestros medios por ubicación'
                : 'Explora nuestros medios por categoría.'}
            </p>
          </aside>

          <div className="availability-explorer__stage">
            <div className="availability-explorer__stage-heading">
              <h2
                className="availability-explorer__mobile-title"
                aria-live="polite"
              >
                {explorerItems[activeIndex]?.name}
              </h2>
              <div
                className="availability-explorer__switcher availability-explorer__switcher--mobile"
                role="group"
                aria-label="Organizar espacios por"
              >
                <button
                  className={explorerView === 'locations' ? 'is-active' : undefined}
                  type="button"
                  aria-pressed={explorerView === 'locations'}
                  onClick={() => selectExplorerView('locations')}
                >
                  Ubicación
                </button>
                <button
                  className={explorerView === 'categories' ? 'is-active' : undefined}
                  type="button"
                  aria-label="Tipo de medio"
                  aria-pressed={explorerView === 'categories'}
                  onClick={() => selectExplorerView('categories')}
                >
                  <span className="availability-explorer__switcher-label--full">
                    Tipo de medio
                  </span>
                  <span className="availability-explorer__switcher-label--short" aria-hidden="true">
                    Medio
                  </span>
                </button>
              </div>
            </div>
            <div className="availability-explorer__image-frame availability-explorer__image-frame--desktop">
              <img
                className="availability-explorer__image"
                src={activeImage}
                alt={activeImageAlt}
                draggable={false}
              />
              <div className="availability-explorer__image-shade" aria-hidden="true" />
              <button
                className="availability-explorer__image-open"
                type="button"
                aria-label={`Ver disponibilidad de ${explorerItems[activeIndex]?.name}`}
                onClick={openCatalogModal}
              />
            </div>

            <div
              className="availability-explorer__image-carousel"
              ref={mobileCarousel}
              onPointerDown={() => {
                mobileCarouselTarget.current = null
              }}
              onScroll={(event) => syncNativeCarousel(event.currentTarget)}
              aria-label={
                explorerView === 'locations'
                  ? 'Carrusel de ubicaciones'
                  : 'Carrusel de tipos de medio'
              }
            >
              {explorerItems.map((item, index) => (
                <div
                  className="availability-explorer__image-slide"
                  aria-label={`${index + 1} de ${explorerItems.length}: ${item.name}`}
                  key={item.id}
                >
                  <img
                    className="availability-explorer__image"
                    src={item.image}
                    alt={item.imageAlt}
                    draggable={false}
                    loading={index === 0 ? 'eager' : 'lazy'}
                    fetchPriority={index === 0 ? 'high' : 'low'}
                    decoding="async"
                  />
                  <div className="availability-explorer__image-shade" aria-hidden="true" />
                  <button
                    className="availability-explorer__image-open"
                    type="button"
                    aria-label={`Ver disponibilidad de ${item.name}`}
                    onClick={(event) => openCatalogModal(event, item.id)}
                  />
                </div>
              ))}
            </div>

            <div className="availability-explorer__carousel-dots" aria-label="Seleccionar tarjeta">
              {explorerItems.map((item, index) => (
                <button
                  className={index === activeIndex ? 'is-active' : undefined}
                  type="button"
                  aria-label={`Ver ${item.name}`}
                  aria-current={index === activeIndex ? 'true' : undefined}
                  onClick={() => goToExplorerItem(index)}
                  key={item.id}
                />
              ))}
            </div>

            <div className="availability-explorer__stage-actions">
              <button
                className="availability-explorer__contact"
                type="button"
                onClick={openCatalogModal}
              >
                Ver disponibilidad
                <span aria-hidden="true">↗</span>
              </button>

              <div className="availability-explorer__controls">
                <button
                  type="button"
                  aria-label={
                    explorerView === 'locations'
                      ? 'Ubicación anterior'
                      : 'Categoría anterior'
                  }
                  disabled={activeIndex === 0}
                  onClick={() => goToExplorerItem(activeIndex - 1)}
                >
                  ←
                </button>
                <button
                  type="button"
                  aria-label={
                    explorerView === 'locations'
                      ? 'Ubicación siguiente'
                      : 'Categoría siguiente'
                  }
                  disabled={activeIndex === explorerItems.length - 1}
                  onClick={() => goToExplorerItem(activeIndex + 1)}
                >
                  →
                </button>
              </div>
            </div>
          </div>

          <aside className="availability-explorer__inventory">
            <div className="availability-explorer__inventory-heading">
              <p className="availability-explorer__label">
                {explorerView === 'locations'
                  ? 'Medios disponibles'
                  : `Medios ${activeCategory.name}`}
              </p>
            </div>

            <ul className="availability-explorer__media-list" ref={inventoryList}>
              {inventoryMedia.map((medium) => (
                <li
                  className="availability-explorer__medium"
                  key={`${medium.locationId}-${medium.name}`}
                >
                  <button
                    className="availability-explorer__medium-open"
                    type="button"
                    aria-label={`Abrir ${medium.name} en ${medium.locationName}`}
                    onClick={(event) => openInventoryMedium(
                      event,
                      medium.locationId,
                      medium.id,
                    )}
                  >
                    <span
                      className={`availability-explorer__status${
                        medium.available <= 0
                          ? ' is-unavailable'
                          : medium.available <= 3
                            ? ' is-low'
                            : ''
                      }`}
                      aria-hidden="true"
                    />
                    <div className="availability-explorer__medium-copy">
                      <p>{medium.name}</p>
                      {explorerView === 'categories' && (
                        <span>{medium.locationName}</span>
                      )}
                    </div>
                    <strong aria-label={`${medium.available} disponibles`}>
                      {medium.available}
                    </strong>
                  </button>
                </li>
              ))}
            </ul>

            {showInventoryScrollCue && (
              <button
                className="availability-explorer__scroll-cue"
                type="button"
                aria-label="Mostrar más medios disponibles"
                onClick={() => {
                  const list = inventoryList.current
                  if (!list) return
                  list.scrollBy({
                    top: list.clientHeight * 0.55,
                    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
                  })
                }}
              >
                <span aria-hidden="true">↓</span>
              </button>
            )}

          </aside>
          </div>
          ) : (
          <div
            id="availability-panel-digital"
            className="availability-explorer__digital"
            role="tabpanel"
            aria-labelledby="availability-tab-digital"
          >
            <h2>Eleva tu marca en pantallas digitales.</h2>
            <p className="availability-explorer__digital-copy">
                Imagina tu marca en las pantallas que tu público ve todos los días. Contáctanos y una
                especialista en medios te ayudará a elegir las ubicaciones y los formatos ideales para
                elevar tu marca.
            </p>
            <button
              className="availability-explorer__digital-contact"
              type="button"
              onClick={onContact}
            >
                Contacta a nuestra especialista de medios
              <span aria-hidden="true">↗</span>
            </button>
            <DigitalMediaGallery />
          </div>
          )}
          </section>

        </div>
      </div>
    </main>
    <div className="availability-page__footer">
      <SiteFooter onContact={onContact} />
    </div>
    {catalogModal && (
      <AvailabilityCatalogModal
        key={`${catalogModal.view}:${catalogModal.itemId}`}
        catalog={catalog}
        context={catalogModal}
        detailKey={detailKey}
        selectedKeys={selectedSpaceKeys}
        quantities={quantities}
        onClose={closeCatalogModal}
        onContact={onContact}
        onDetailChange={setCatalogDetail}
        onOpenSelection={onOpenSelection}
        onSelectedKeysChange={onSelectedSpaceKeysChange}
        onQuantityChange={onQuantityChange}
      />
    )}
    </>
  )
}
