import { useRef } from 'react'
import { gsap, useGSAP } from '../animation/gsap'
import { prefersReducedMotion } from '../animation/motion'
import digitalCylinderBlue from '../assets/images/digital-media-gallery/digital-cylinder-las-ramblas-blue.webp'
import digitalCylinderChangan from '../assets/images/digital-media-gallery/digital-cylinder-las-ramblas-changan.webp'
import digitalCylinderPlaza from '../assets/images/digital-media-gallery/digital-cylinder-las-ramblas-plaza.webp'
import digitalCylinderRed from '../assets/images/digital-media-gallery/digital-cylinder-las-ramblas-red.webp'
import digitalScreenRed from '../assets/images/digital-media-gallery/digital-screen-las-ramblas-red.webp'
import digitalTotemsKia from '../assets/images/digital-media-gallery/digital-totems-urban-corridor-kia.webp'
import digitalTotems from '../assets/images/digital-media-gallery/digital-totems-urban-corridor.webp'
import digitalTripleScreen from '../assets/images/digital-media-gallery/digital-triple-screen-corridor.webp'
import { assetUrl } from '../lib/assetUrl'

const digitalMediaImages = [
  {
    src: assetUrl(digitalScreenRed),
    alt: 'Pantalla digital de gran formato en Las Ramblas',
  },
  {
    src: assetUrl(digitalCylinderRed),
    alt: 'Cilindro digital iluminado en una plaza comercial',
  },
  {
    src: assetUrl(digitalTotems),
    alt: 'Red de pantallas digitales en un corredor urbano',
  },
  {
    src: assetUrl(digitalCylinderPlaza),
    alt: 'Cilindro digital en el centro de una plaza comercial',
  },
  {
    src: assetUrl(digitalCylinderChangan),
    alt: 'Cilindro digital con campaña automotriz en Las Ramblas',
  },
  {
    src: assetUrl(digitalTripleScreen),
    alt: 'Pantalla digital triple junto a una vía principal',
  },
  {
    src: assetUrl(digitalTotemsKia),
    alt: 'Pantallas digitales verticales con campaña automotriz',
  },
  {
    src: assetUrl(digitalCylinderBlue),
    alt: 'Cilindro digital azul junto a una fuente',
  },
]

export function DigitalMediaGallery() {
  const gallery = useRef<HTMLElement>(null)

  useGSAP(
    (_, contextSafe) => {
      const root = gallery.current
      const track = root?.querySelector<HTMLElement>(
        '.digital-media-gallery__track',
      )
      if (!root || !track || prefersReducedMotion()) return

      const loop = gsap.fromTo(
        track,
        { xPercent: 0 },
        {
          xPercent: -50,
          duration: 42,
          ease: 'none',
          force3D: true,
          repeat: -1,
        },
      )
      const playback = { rate: 1 }
      const setPlaybackRate = contextSafe!((rate: number) => {
        gsap.to(playback, {
          rate,
          duration: rate === 0 ? .55 : .8,
          ease: 'power2.out',
          overwrite: true,
          onUpdate: () => loop.timeScale(playback.rate),
        })
      })
      const pause = () => setPlaybackRate(0)
      const resume = () => setPlaybackRate(1)
      const resumeAfterFocus = (event: FocusEvent) => {
        if (!root.contains(event.relatedTarget as Node | null)) resume()
      }
      const observer = new IntersectionObserver(([entry]) => {
        loop.paused(!entry.isIntersecting)
      })

      root.addEventListener('pointerenter', pause)
      root.addEventListener('pointerleave', resume)
      root.addEventListener('focusin', pause)
      root.addEventListener('focusout', resumeAfterFocus)
      observer.observe(root)

      return () => {
        observer.disconnect()
        root.removeEventListener('pointerenter', pause)
        root.removeEventListener('pointerleave', resume)
        root.removeEventListener('focusin', pause)
        root.removeEventListener('focusout', resumeAfterFocus)
        loop.kill()
      }
    },
    { scope: gallery },
  )

  return (
    <section
      className="digital-media-gallery"
      aria-label="Galería de medios digitales"
      ref={gallery}
    >
      <div className="digital-media-gallery__track">
        {[0, 1].map((groupIndex) => (
          <div
            className="digital-media-gallery__group"
            aria-hidden={groupIndex === 1 ? 'true' : undefined}
            key={groupIndex}
          >
            {digitalMediaImages.map((image, index) => (
              <figure
                className={`digital-media-gallery__tile is-tile-${index + 1}`}
                key={`${groupIndex}-${image.src}`}
              >
                <img
                  src={image.src}
                  alt={groupIndex === 1 ? '' : image.alt}
                  loading="lazy"
                  decoding="async"
                />
              </figure>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
