import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBus } from '@ng-icons/lucide';
import { HlmAspectRatioImports } from '@spartan-ng/helm/aspect-ratio';
import { HlmButton, buttonVariants } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { afterNextGsap } from '../../core/animation/gsap';
import { IntroService } from '../../core/animation/intro';
import { PlanTripHover } from '../../core/animation/plan-trip-hover';
import { SmoothScroll } from '../../core/animation/smooth-scroll';
import { BookingApi } from '../../core/api/booking-api';
import { CatalogService } from '../../core/catalog/catalog';
import { PUBLIC_CONFIG } from '../../core/config/public-config';
import {
  appendWordmarkDraw,
  prepareWordmarkDraw,
  queryWordmark,
} from '../../core/animation/wordmark-intro';
import { HOME_HERO_IMAGE } from '../../core/catalog/tours';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { HorizGallery } from '../../core/layout/horiz-gallery';
import { WordmarkSvg } from '../../core/layout/wordmark-svg';

@Component({
  selector: 'app-landing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    HlmButton,
    HlmCardImports,
    HlmAspectRatioImports,
    NgOptimizedImage,
    WordmarkSvg,
    HorizGallery,
    PlanTripHover,
    NgIcon,
  ],
  providers: [provideIcons({ lucideBus })],
  templateUrl: './landing.html',
  styleUrl: './landing.css',
})
export class Landing {
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly intro = inject(IntroService);
  private readonly smooth = inject(SmoothScroll);
  private readonly destroyRef = inject(DestroyRef);
  private readonly motionReady = signal(false);
  private bindWhy: (() => void) | undefined;
  private bindClose: (() => void) | undefined;

  protected readonly i18n = inject(I18nService);
  private readonly catalog = inject(CatalogService);
  protected readonly planTrip = this.catalog.planTrip;
  protected readonly heroImage = this.catalog.mediaImage('home.hero', HOME_HERO_IMAGE);
  protected readonly destinations = this.catalog.destinations;
  protected readonly destRatio = 4 / 5;
  protected readonly reserveBtnClass = `${buttonVariants({ size: 'lg' })} w-fit self-start`;
  private readonly api = inject(BookingApi);
  private readonly engine = inject(PUBLIC_CONFIG).bookingEngineEnabled;
  private readonly plans = resource({
    params: () => (this.engine ? true : undefined),
    loader: () => this.api.fullDayPlans(),
  });
  /** The first Full Day plan as a sample day: one tour per block, with the transfer that leads to it. */
  protected readonly sampleDay = computed(() => {
    const result = this.plans.value();
    const plan = result?.ok ? result.data.data[0] : undefined;
    if (!plan) {
      return null;
    }
    const locale = this.i18n.locale();
    const steps = plan.blocks.flatMap((block) => {
      const tour = block.tours.map((t) => this.catalog.tourById(t.slug)).find((t) => !!t);
      return tour
        ? [
            {
              id: block.id,
              block: block.name[locale] ?? block.name.es,
              time: block.startTime,
              titleKey: tour.titleKey,
              image: tour.image,
              transfer: block.transfer,
            },
          ]
        : [];
    });
    return steps.length >= plan.minTours
      ? {
          steps,
          deal: this.i18n.t('home.fullDayDeal').replace('{percent}', String(plan.discountPercent)),
        }
      : null;
  });
  protected readonly pitchBeats = [
    'home.pitchBeat1',
    'home.pitchBeat2',
    'home.pitchBeat3',
  ] as const;

  constructor() {
    let cancelled = false;
    this.destroyRef.onDestroy(() => {
      cancelled = true;
      // Leaving mid-intro would keep header, WhatsApp and cookie banner hidden on the next page.
      this.intro.complete();
    });

    effect(() => {
      this.i18n.locale();
      // The sample day arrives after the first paint; the section's entrance must include it.
      this.sampleDay();
      if (!this.motionReady()) {
        return;
      }

      requestAnimationFrame(() => {
        this.bindWhy?.();
        this.bindClose?.();
      });
    });

    afterNextGsap(
      (gsap, { ScrollTrigger, SplitText }) => {
        const hero = this.host.nativeElement.querySelector('[data-hero]');
        const stage = this.host.nativeElement.querySelector('.wordmark-stage');
        const wordmark = this.host.nativeElement.querySelector('.wordmark-svg');
        const photo = this.host.nativeElement.querySelector('[data-hero-photo]');
        const copy = this.host.nativeElement.querySelector('[data-hero-copy]');
        if (
          !(hero instanceof HTMLElement) ||
          !(stage instanceof HTMLElement) ||
          !(wordmark instanceof SVGElement) ||
          !(photo instanceof HTMLElement) ||
          !(copy instanceof HTMLElement)
        ) {
          return;
        }

        const parts = queryWordmark(wordmark);
        const header = document.querySelector('app-site-header');
        const fab = document.querySelector('app-whatsapp-fab');
        const chrome = [header, fab].filter((el): el is Element => el instanceof Element);

        const paintPhotoRest = () => {
          stage.classList.add('hero-rest');
          gsap.set(stage, { autoAlpha: 0 });
          gsap.set(photo, { autoAlpha: 1 });
          gsap.set(copy, { autoAlpha: 1, y: 0 });
          if (chrome.length) {
            gsap.set(chrome, { autoAlpha: 1 });
          }
          hero.classList.remove('hero-intro');
          document.documentElement.dataset['intro'] = 'done';
        };

        const splits: { revert: () => void }[] = [];
        const tweens: { kill: () => void; scrollTrigger?: { kill: () => void } }[] = [];

        // Every section below the hero enters the same way as Full Days: once, at reading pace.
        this.bindWhy = () => {
          tweens.splice(0).forEach((tween) => {
            tween.scrollTrigger?.kill();
            tween.kill();
          });
          splits.splice(0).forEach((split) => split.revert());
          if (!SplitText) {
            return;
          }

          const q = (selector: string) => [...this.host.nativeElement.querySelectorAll(selector)];
          const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          const entrance = (trigger: Element) =>
            gsap.timeline({
              defaults: { ease: 'power2.out', duration: 0.6 },
              scrollTrigger: { trigger, start: 'top 75%', once: true },
            });

          for (const [name, key] of [
            ['why', 'home.whyHeadline'],
            ['featured', 'home.featuredTitle'],
          ]) {
            const headline = this.host.nativeElement.querySelector(`[data-${name}-headline]`);
            if (!(headline instanceof HTMLElement)) {
              continue;
            }
            headline.textContent = this.i18n.t(key);
            if (reduced) {
              continue;
            }
            const split = new SplitText(headline, { type: 'words,lines' });
            splits.push(split);
            tweens.push(
              entrance(headline)
                .from(q(`[data-${name}-eyebrow]`), { y: 12, autoAlpha: 0, duration: 0.4 })
                .from(split.words, { y: 24, autoAlpha: 0, stagger: 0.035 }, '-=0.2')
                .from(q(`[data-${name}-support]`), { y: 16, autoAlpha: 0 }, '-=0.3')
                // Fade only: a transform left on the gallery's parent would break its pinned scroll.
                .from(q(`[data-${name}-gallery]`), { autoAlpha: 0, duration: 0.7 }, '-=0.3'),
            );
          }

          const destinations = q('[data-destinations] .dest-card');
          if (!reduced && destinations.length) {
            tweens.push(
              entrance(destinations[0]).from(destinations, {
                y: 24,
                autoAlpha: 0,
                stagger: 0.12,
                clearProps: 'transform',
              }),
            );
          }
        };

        let closeSplit: { revert: () => void; words: Element[] } | undefined;
        let closeTween: { kill: () => void; scrollTrigger?: { kill: () => void } } | undefined;

        this.bindClose = () => {
          closeTween?.scrollTrigger?.kill();
          closeTween?.kill();
          closeSplit?.revert();
          closeSplit = undefined;
          closeTween = undefined;

          const pitch = this.host.nativeElement.querySelector('[data-pitch]');
          const headline = this.host.nativeElement.querySelector('[data-pitch-headline]');
          const q = (selector: string) => [...this.host.nativeElement.querySelectorAll(selector)];
          if (!(pitch instanceof HTMLElement) || !(headline instanceof HTMLElement) || !SplitText) {
            return;
          }

          headline.textContent = this.i18n.t('home.pitchHeadline');
          if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
          }

          // Plays once as the section comes in, at reading pace, instead of following the scroll:
          // with a scrub the card and the last lines were still half faded while being read.
          closeSplit = new SplitText(headline, { type: 'words,lines' });
          closeTween = gsap
            .timeline({
              defaults: { ease: 'power2.out', duration: 0.6 },
              scrollTrigger: { trigger: pitch, start: 'top 70%', once: true },
            })
            .from(q('[data-pitch-eyebrow]'), { y: 12, autoAlpha: 0, duration: 0.4 })
            .from(closeSplit.words, { y: 24, autoAlpha: 0, stagger: 0.035 }, '-=0.2')
            .from(q('[data-pitch-beat]'), { y: 16, autoAlpha: 0, stagger: 0.12 }, '-=0.3')
            .from(q('[data-pitch-cta]'), { y: 12, autoAlpha: 0, duration: 0.45 }, '-=0.3')
            .from(q('[data-pitch-card]'), { x: 24, autoAlpha: 0, duration: 0.7 }, 0.35)
            .from(
              q('[data-pitch-step]'),
              { y: 12, autoAlpha: 0, stagger: 0.12, duration: 0.45 },
              0.6,
            );
        };

        return gsap.context(() => {
          const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          const playIntro = !reduced && this.intro.shouldPlay();

          if (!playIntro) {
            paintPhotoRest();
          } else {
            stage.classList.remove('hero-rest');
            hero.classList.add('hero-intro');
            prepareWordmarkDraw(gsap, parts, { stage, copy, header, fab });
            gsap.set(photo, { autoAlpha: 0 });
            this.intro.markPlaying();

            const tl = gsap.timeline({
              defaults: { ease: 'power1.inOut' },
              onComplete: () => {
                if (cancelled) {
                  return;
                }
                void this.smooth.whenReady().then(() => ScrollTrigger.refresh());
              },
            });

            appendWordmarkDraw(tl, parts, this.catalog.introStyle());
            tl.add(() => {
              stage.classList.add('hero-rest');
            })
              .to(stage, { autoAlpha: 0, duration: 0.45, ease: 'power2.inOut' })
              .to(photo, { autoAlpha: 1, duration: 0.7, ease: 'power2.out' })
              .to(copy, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power2.out' }, '<')
              .add(() => {
                hero.classList.remove('hero-intro');
                this.intro.complete();
              });

            if (chrome.length) {
              tl.to(chrome, { autoAlpha: 1, duration: 0.5, ease: 'power2.out' }, '-=0.5');
            }
          }

          this.motionReady.set(true);
        }, this.host.nativeElement);
      },
      { morphSvg: false, drawSvg: true, splitText: true },
    );
  }
}
