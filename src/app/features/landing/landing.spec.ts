import { IMAGE_LOADER } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideSpartanHlm } from '@spartan-ng/helm/utils';
import { INTRO_STORAGE_KEY } from '../../core/animation/intro';
import { DEFAULT_PUBLIC_CONFIG, PUBLIC_CONFIG } from '../../core/config/public-config';
import { remoteImageLoader } from '../../core/images/remote-image-loader';
import { mockApi } from '../../testing/mock-api';
import { settle } from '../../testing/settle';
import { Landing } from './landing';

describe('Landing', () => {
  beforeEach(async () => {
    sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
    document.documentElement.dataset['intro'] = 'done';
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
        onchange: null,
      }),
    });

    await TestBed.configureTestingModule({
      imports: [Landing],
      providers: [
        provideRouter([]),
        provideSpartanHlm(),
        { provide: IMAGE_LOADER, useValue: remoteImageLoader },
      ],
    }).compileComponents();
  });

  it('rests on the dune photo with the wordmark marked aside', async () => {
    const fixture = TestBed.createComponent(Landing);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const hero = compiled.querySelector('[data-hero]');
    const photo = hero?.querySelector('[data-hero-photo]');

    expect(hero?.querySelector('h1')?.textContent?.trim()).toBe('Desert days in Ica');
    expect(hero?.textContent).toContain(
      'Dune buggies, vineyard sunsets, and nights by the oasis — planned around your pace.',
    );
    expect(photo?.getAttribute('alt')).toBe('');
    expect(photo?.className).toContain('object-[center_40%]');
    expect(photo?.className).toContain('rounded-none');
    expect(photo?.getAttribute('src') ?? photo?.getAttribute('ngsrc')).toContain(
      'photo-1509316785289-025f5b846b35',
    );
    expect(compiled.querySelector('.wordmark-stage')?.className).toContain('hero-rest');
    expect(hero?.querySelectorAll('a[hlmBtn], a[data-slot="button"]').length).toBe(1);
    expect(compiled.querySelector('a[href="/tours#huacachina"]')).not.toBeNull();
    expect(compiled.querySelector('a[href="/tours#paracas"]')).not.toBeNull();
    expect(compiled.querySelector('a[href="/tours#nazca"]')).not.toBeNull();
  });

  it('shows a sample Full Day from the first plan and links to the builder', async () => {
    const block = (id: string, slug: string, start: string) => ({
      id,
      position: 1,
      name: { es: 'Mañana', en: 'Morning' },
      destination: 'paracas',
      startTime: start,
      endTime: '23:00',
      optional: true,
      transfer: 'INCLUDED' as const,
      transferMinutes: 60,
      tours: [{ slug }],
    });
    const mock = mockApi({
      'GET /public/full-day-plans': () => ({
        body: {
          data: [
            {
              slug: 'paracas-huacachina',
              discountPercent: 10,
              minTours: 2,
              blocks: [block('b1', 'ballestas', '07:00'), block('b2', 'dune-buggy', '15:00')],
            },
          ],
        },
      }),
    });
    TestBed.overrideProvider(PUBLIC_CONFIG, {
      useValue: { ...DEFAULT_PUBLIC_CONFIG, bookingEngineEnabled: true },
    });
    const fixture = TestBed.createComponent(Landing);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    mock.restore();

    expect(el.querySelectorAll('#home-full-day ol img')).toHaveLength(2);
    expect(el.querySelector('#home-full-day')?.textContent).toContain(
      'Get 10% off when you build your Full Day',
    );
    expect(el.querySelector('#home-full-day')?.textContent).toContain('Transfer included');
    expect(el.querySelector('#home-full-day-cta')?.getAttribute('href')).toBe('/full-days');
  });
});
