import { IMAGE_LOADER, NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { HlmButton } from '@spartan-ng/helm/button';
import { lucideChevronLeft, lucideChevronRight, lucideX } from '@ng-icons/lucide';
import { I18nService } from '../../../core/i18n/i18n';
import { TranslatePipe } from '../../../core/i18n/translate-pipe';

@Component({
  selector: 'app-tour-gallery',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, NgIcon, HlmButton, TranslatePipe],
  providers: [provideIcons({ lucideChevronLeft, lucideChevronRight, lucideX })],
  host: {
    class: 'block w-full',
  },
  template: `
    <section [attr.aria-label]="'tour.galleryLabel' | translate: i18n.locale()">
      <div
        class="flex snap-x snap-mandatory gap-3 overflow-x-auto md:grid md:h-[min(56svh,32rem)] md:snap-none md:grid-cols-3 md:grid-rows-2 md:overflow-visible"
      >
        @for (src of photos(); track src; let i = $index) {
          <div
            class="relative aspect-[16/10] w-[88%] shrink-0 snap-center overflow-hidden md:aspect-auto md:h-full md:w-auto md:min-h-0"
            [class.md:col-span-2]="i === 0"
            [class.md:row-span-2]="i === 0"
            [class.md:hidden]="i > 2"
          >
            <img
              [ngSrc]="src"
              fill
              [priority]="i === 0"
              [sizes]="
                i === 0 ? '(min-width: 768px) 48rem, 88vw' : '(min-width: 768px) 24rem, 88vw'
              "
              [alt]="alt(i)"
              class="rounded-none object-cover"
            />
            <button
              type="button"
              class="absolute inset-0 flex cursor-zoom-in items-center justify-center"
              [attr.aria-label]="i18n.t('tour.galleryOpen').replace('{n}', '' + (i + 1))"
              (click)="open(i)"
            >
              @if (i === 2 && photos().length > 3) {
                <span
                  class="hidden size-full items-center justify-center bg-black/50 font-heading text-4xl text-white md:flex"
                  >+{{ photos().length - 3 }}</span
                >
              }
            </button>
          </div>
        }
      </div>

      <dialog
        #viewer
        class="m-auto max-h-none max-w-none overflow-visible bg-transparent p-0 backdrop:bg-black/85"
        (click)="$event.target === viewer && viewer.close()"
        (keydown.arrowLeft)="step(-1)"
        (keydown.arrowRight)="step(1)"
      >
        <div class="relative flex items-center justify-center">
          <img
            [src]="viewerSrc()"
            [srcset]="viewerSrcset()"
            sizes="92vw"
            loading="lazy"
            [alt]="alt(current())"
            class="max-h-[82svh] max-w-[92vw] rounded-lg object-contain"
          />
          <button
            type="button"
            hlmBtn
            variant="ghost"
            size="icon-lg"
            class="absolute -top-12 right-0 rounded-full bg-white/15 hover:bg-white/25 text-white hover:text-white"
            [attr.aria-label]="'tour.galleryClose' | translate: i18n.locale()"
            (click)="viewer.close()"
          >
            <ng-icon name="lucideX" />
          </button>
          @if (photos().length > 1) {
            <button
              type="button"
              hlmBtn
            variant="ghost"
            size="icon-lg"
            class="absolute top-1/2 left-3 rounded-full bg-black/60 hover:bg-black/80 text-white hover:text-white"
              [attr.aria-label]="'tour.galleryPrev' | translate: i18n.locale()"
              (click)="step(-1)"
            >
              <ng-icon name="lucideChevronLeft" />
            </button>
            <button
              type="button"
              hlmBtn
            variant="ghost"
            size="icon-lg"
            class="absolute top-1/2 right-3 rounded-full bg-black/60 hover:bg-black/80 text-white hover:text-white"
              [attr.aria-label]="'tour.galleryNext' | translate: i18n.locale()"
              (click)="step(1)"
            >
              <ng-icon name="lucideChevronRight" />
            </button>
            <span
              class="absolute -bottom-11 left-1/2 -translate-x-1/2 rounded-full bg-white/15 px-3 py-1 text-sm text-white"
              >{{ current() + 1 }} / {{ photos().length }}</span
            >
          }
        </div>
      </dialog>
    </section>
  `,
})
export class TourGallery {
  readonly photos = input.required<readonly string[]>();
  readonly title = input.required<string>();
  protected readonly i18n = inject(I18nService);
  protected readonly current = signal(0);
  // The viewer is a plain <img> (its size is unknown), so it asks the same loader as ngSrc: without it, it downloaded the multi-MB originals.
  private readonly loader = inject(IMAGE_LOADER);
  protected readonly viewerSrc = computed(() =>
    this.loader({ src: this.photos()[this.current()], width: 1280 }),
  );
  protected readonly viewerSrcset = computed(() =>
    [768, 1280, 1920]
      .map((width) => `${this.loader({ src: this.photos()[this.current()], width })} ${width}w`)
      .join(', '),
  );
  private readonly viewer = viewChild.required<ElementRef<HTMLDialogElement>>('viewer');

  protected open(index: number): void {
    this.current.set(index);
    this.viewer().nativeElement.showModal();
  }

  protected step(delta: number): void {
    const total = this.photos().length;
    this.current.update((i) => (i + delta + total) % total);
  }

  protected alt(index: number): string {
    return this.i18n
      .t('tour.photoAlt')
      .replace('{tour}', this.title())
      .replace('{n}', String(index + 1));
  }
}
