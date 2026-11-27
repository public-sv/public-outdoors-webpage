import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { useCallback, useEffect, useState } from 'react'
import { PageMetadata } from './components/PageMetadata'
import { ContactCard } from './components/ContactCard'
import { AvailabilitySelectionAccess } from './components/AvailabilitySelectionAccess'
import { AvailabilitySelectionModal } from './components/AvailabilitySelectionModal'
import {
  AvailabilityCatalogModal,
  type AvailabilityCatalogModalContext,
} from './components/AvailabilityCatalogModal'
import { SiteNavigation } from './components/SiteNavigation'
import type { AvailabilityCatalog } from './data/availability'
import { useAvailabilityCatalog } from './hooks/useAvailabilityCatalog'
import { useAvailabilitySelection } from './hooks/useAvailabilitySelection'
import { AvailabilityPage } from './views/AvailabilityPage'
import { IndoorPage } from './views/IndoorPage'
import { InnovationsPage } from './views/InnovationsPage'
import { NotFoundPage } from './views/NotFoundPage'
import { OutdoorPage } from './views/OutdoorPage'
import { GalleryScene } from './sections/GalleryScene'
import { HistoryScene } from './sections/HistoryScene'
import { ImpactScene } from './sections/ImpactScene'
import { IntroScene } from './sections/IntroScene'
import { PurposeScene } from './sections/PurposeScene'
import { TeamScene } from './sections/TeamScene'
import { ScrollTrigger } from './animation/gsap'
import './App.css'

function HomePage() {
  const location = useLocation()
  const [contactOpen, setContactOpen] = useState(false)
  const [navigationRevealed, setNavigationRevealed] = useState(false)
  const [navigationDark, setNavigationDark] = useState(false)

  const handleMaskStateChange = useCallback((complete: boolean) => {
    setNavigationRevealed(complete)
  }, [])

  useEffect(() => {
    const targetId = location.hash.slice(1)
    const validTargets = new Set([
      'hero',
      'indoor-gallery',
      'outdoor-gallery',
      'innovaciones-gallery',
      'medios',
      'team',
      'history',
    ])
    if (!validTargets.has(targetId)) return

    let scrollFrame = 0
    const renderFrame = requestAnimationFrame(() => {
      window.dispatchEvent(new Event(
        targetId === 'hero'
          ? 'public:navigate-home'
          : 'public:navigate-to-media',
      ))

      scrollFrame = requestAnimationFrame(() => {
        const target = document.getElementById(targetId)
        if (!target) return

        ScrollTrigger.refresh()
        target.scrollIntoView({
          // The gallery overview sits after the pinned hero. Jumping directly
          // avoids interpolating through stale pin measurements during routing.
          behavior: targetId === 'medios'
            || window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'auto'
            : 'smooth',
          block: 'start',
        })
        ScrollTrigger.update()
      })
    })

    return () => {
      cancelAnimationFrame(renderFrame)
      cancelAnimationFrame(scrollFrame)
    }
  }, [location.hash])

  const scrollToMedia = (
    event: React.MouseEvent<HTMLAnchorElement>,
    collectionId: 'indoor' | 'outdoor' | 'innovaciones',
  ) => {
    const collection = document.getElementById(`${collectionId}-gallery`)

    if (!collection) return

    event.preventDefault()
    window.dispatchEvent(new Event('public:navigate-to-media'))
    window.requestAnimationFrame(() => {
      collection.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
        block: 'start',
      })
    })
  }

  return (
    <>
      <SiteNavigation
        revealed
        hideButterfly={!navigationRevealed}
        lightSurface={!navigationDark}
        onContact={() => setContactOpen(true)}
        onMedia={scrollToMedia}
        reserveSelectionSpace
      />

      <main id="hero">
        <IntroScene
          onMaskStateChange={handleMaskStateChange}
          onNavigationToneChange={setNavigationDark}
        />
        <GalleryScene onContact={() => setContactOpen(true)} />
        <ImpactScene />
        <PurposeScene />
        <TeamScene />
        <HistoryScene onContact={() => setContactOpen(true)} />
      </main>

      {contactOpen && <ContactCard onClose={() => setContactOpen(false)} />}
    </>
  )
}

interface AvailabilityRouteProps {
  catalog: AvailabilityCatalog
  selectedKeys: Set<string>
  quantities: Record<string, number>
  onOpenSelection: () => void
  onSelectedKeysChange: (next: Set<string>) => void
  onQuantityChange: (key: string, quantity: number) => void
}

function AvailabilityRoute({
  catalog,
  selectedKeys,
  quantities,
  onOpenSelection,
  onSelectedKeysChange,
  onQuantityChange,
}: AvailabilityRouteProps) {
  const [contactOpen, setContactOpen] = useState(false)

  return (
    <>
      <SiteNavigation
        revealed
        onContact={() => setContactOpen(true)}
        onMedia={() => undefined}
        reserveSelectionSpace
      />

      <AvailabilityPage
        catalog={catalog}
        onContact={() => setContactOpen(true)}
        onOpenSelection={onOpenSelection}
        selectedSpaceKeys={selectedKeys}
        quantities={quantities}
        onSelectedSpaceKeysChange={onSelectedKeysChange}
        onQuantityChange={onQuantityChange}
      />

      {contactOpen && <ContactCard onClose={() => setContactOpen(false)} />}
    </>
  )
}

function AvailabilityCatalogOverlay({
  catalog,
  selectedKeys,
  quantities,
  onOpenSelection,
  onSelectedKeysChange,
  onQuantityChange,
}: AvailabilityRouteProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const [contactOpen, setContactOpen] = useState(false)
  const searchParams = new URLSearchParams(location.search)
  const itemId = searchParams.get('type') as
    | 'indoor'
    | 'outdoor'
    | 'innovations'
    | null
  const locationId = searchParams.get('location')
  const spaceId = searchParams.get('space')
  const detailKey = locationId && spaceId ? `${locationId}:${spaceId}` : null
  const backgroundScrollY = location.state?.backgroundScrollY as
    | number
    | undefined
  const backgroundAnchor = location.state?.backgroundAnchor as
    | {
        collectionId: 'indoor' | 'outdoor' | 'innovaciones'
        top: number
      }
    | undefined
  const backgroundAnchorCollectionId = backgroundAnchor?.collectionId
  const backgroundAnchorTop = backgroundAnchor?.top
  const context: AvailabilityCatalogModalContext = {
    view: 'categories',
    itemId: itemId ?? 'indoor',
    origin: location.state?.transitionOrigin,
  }

  useEffect(() => {
    if (typeof backgroundScrollY !== 'number') return

    const previousScrollRestoration = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'

    const restorePosition = () => {
      const anchor = backgroundAnchorCollectionId
        ? document.querySelector<HTMLElement>(
            `.collection--${backgroundAnchorCollectionId} a.collection-heading__availability`,
          )
        : null
      const top = anchor && typeof backgroundAnchorTop === 'number'
        ? window.scrollY + anchor.getBoundingClientRect().top - backgroundAnchorTop
        : backgroundScrollY

      window.scrollTo({ top, behavior: 'instant' })
    }
    const openFrame = window.requestAnimationFrame(restorePosition)

    return () => {
      window.cancelAnimationFrame(openFrame)
      let fallbackFrame = 0
      const finishRestore = () => {
        window.removeEventListener(
          'public:gallery-rails-restored',
          finishRestore,
        )
        if (fallbackFrame) window.cancelAnimationFrame(fallbackFrame)
        restorePosition()
        ScrollTrigger.refresh()

        window.requestAnimationFrame(() => {
          restorePosition()
          ScrollTrigger.update()

          window.setTimeout(() => {
            restorePosition()
            ScrollTrigger.update()
          }, 80)
          window.setTimeout(() => {
            restorePosition()
            ScrollTrigger.update()
            window.history.scrollRestoration = previousScrollRestoration
          }, 220)
        })
      }

      window.addEventListener(
        'public:gallery-rails-restored',
        finishRestore,
        { once: true },
      )
      restorePosition()
      window.dispatchEvent(new Event('public:restore-gallery-rails'))

      fallbackFrame = window.requestAnimationFrame(() => {
        fallbackFrame = window.requestAnimationFrame(() => {
          fallbackFrame = window.requestAnimationFrame(finishRestore)
        })
      })
    }
  }, [backgroundAnchorCollectionId, backgroundAnchorTop, backgroundScrollY])

  const setCatalogDetail = useCallback((nextKey: string | null) => {
    const next = new URLSearchParams(location.search)

    if (!nextKey) {
      next.delete('location')
      next.delete('space')
    } else {
      const separator = nextKey.indexOf(':')
      if (separator < 1) return
      next.set('location', nextKey.slice(0, separator))
      next.set('space', nextKey.slice(separator + 1))
    }

    navigate(
      { pathname: location.pathname, search: next.toString() },
      { replace: true, state: location.state },
    )
  }, [location.pathname, location.search, location.state, navigate])

  return (
    <>
      <AvailabilityCatalogModal
        catalog={catalog}
        context={context}
        detailKey={detailKey}
        selectedKeys={selectedKeys}
        quantities={quantities}
        onClose={() => navigate(-1)}
        onContact={() => setContactOpen(true)}
        onDetailChange={setCatalogDetail}
        onOpenSelection={onOpenSelection}
        onSelectedKeysChange={onSelectedKeysChange}
        onQuantityChange={onQuantityChange}
      />
      {contactOpen && <ContactCard onClose={() => setContactOpen(false)} />}
    </>
  )
}

function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const [selectionOpen, setSelectionOpen] = useState(false)
  const openSelection = useCallback(() => setSelectionOpen(true), [])
  const closeSelection = useCallback(() => setSelectionOpen(false), [])
  const exploreAvailabilityCatalog = useCallback(() => {
    setSelectionOpen(false)

    const scrollToCatalog = () => {
      document.getElementById('explorar')?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
        block: 'start',
      })
    }

    navigate('/disponibilidad#explorar', {
      replace: location.pathname === '/disponibilidad',
    })

    requestAnimationFrame(() => requestAnimationFrame(scrollToCatalog))
  }, [location.pathname, navigate])
  const { catalog, catalogSource } = useAvailabilityCatalog()
  const {
    selectedKeys,
    quantities,
    customerName,
    customerEmail,
    customerPhone,
    campaignIdea,
    setSelectedKeys,
    setQuantity,
    setCustomerName,
    setCustomerEmail,
    setCustomerPhone,
    setCampaignIdea,
  } = useAvailabilitySelection()

  useEffect(() => {
    if (catalogSource !== 'live' || selectedKeys.size === 0) return

    const availableKeys = new Set(catalog.locations.flatMap((catalogLocation) =>
      catalogLocation.spaces
        .filter((space) => space.available > 0)
        .map((space) => `${catalogLocation.id}:${space.id}`),
    ))
    const next = new Set([...selectedKeys].filter((key) => availableKeys.has(key)))
    if (next.size !== selectedKeys.size) setSelectedKeys(next)
  }, [catalog.locations, catalogSource, selectedKeys, setSelectedKeys])
  const availabilityType = new URLSearchParams(location.search).get('type')
  const isAvailabilityOverlay =
    location.pathname === '/disponibilidad' &&
    location.state?.availabilityOverlay === true &&
    location.state?.backgroundLocation?.pathname === '/' &&
    ['indoor', 'outdoor', 'innovations'].includes(availabilityType ?? '')
  const backgroundLocation =
    location.pathname === '/disponibilidad' && !isAvailabilityOverlay
      ? undefined
      : location.state?.backgroundLocation

  return (
    <>
      <PageMetadata />
      <AvailabilitySelectionAccess
        selectionCount={selectedKeys.size}
        onOpen={openSelection}
        availabilityPage={location.pathname === '/disponibilidad'}
      />
      <Routes location={backgroundLocation ?? location}>
        <Route path="/" element={<HomePage />} />
        <Route path="/indoor" element={<IndoorPage />} />
        <Route path="/outdoor" element={<OutdoorPage />} />
        <Route path="/innovaciones" element={<InnovationsPage />} />
        <Route path="/innovations" element={<Navigate to="/innovaciones" replace />} />
        <Route
          path="/disponibilidad"
          element={(
            <AvailabilityRoute
              catalog={catalog}
              selectedKeys={selectedKeys}
              quantities={quantities}
              onOpenSelection={openSelection}
              onSelectedKeysChange={setSelectedKeys}
              onQuantityChange={setQuantity}
            />
          )}
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>

      {backgroundLocation && (
        <Routes>
          <Route path="/indoor" element={<IndoorPage modal />} />
          <Route path="/outdoor" element={<OutdoorPage modal />} />
          <Route path="/innovaciones" element={<InnovationsPage modal />} />
          <Route
            path="/disponibilidad"
            element={(
              <AvailabilityCatalogOverlay
                catalog={catalog}
                selectedKeys={selectedKeys}
                quantities={quantities}
                onOpenSelection={openSelection}
                onSelectedKeysChange={setSelectedKeys}
                onQuantityChange={setQuantity}
              />
            )}
          />
        </Routes>
      )}

      {selectionOpen && (
        <AvailabilitySelectionModal
          catalog={catalog}
          selectedKeys={selectedKeys}
          quantities={quantities}
          customerName={customerName}
          customerEmail={customerEmail}
          customerPhone={customerPhone}
          campaignIdea={campaignIdea}
          quoteCatalogReady={catalogSource === 'live'}
          onClose={closeSelection}
          onExploreCatalog={exploreAvailabilityCatalog}
          onSelectedKeysChange={setSelectedKeys}
          onQuantityChange={setQuantity}
          onCustomerNameChange={setCustomerName}
          onCustomerEmailChange={setCustomerEmail}
          onCustomerPhoneChange={setCustomerPhone}
          onCampaignIdeaChange={setCampaignIdea}
        />
      )}
    </>
  )
}

export default App
