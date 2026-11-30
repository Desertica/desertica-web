import { TestBed } from '@angular/core/testing';
import { CatalogService } from '../catalog/catalog';
import { LoadError } from './load-error';

async function render(whatsapp: string | null, canRetry: boolean) {
  await TestBed.configureTestingModule({
    imports: [LoadError],
    providers: [{ provide: CatalogService, useValue: { contact: () => ({ whatsapp }) } }],
  }).compileComponents();
  const fixture = TestBed.createComponent(LoadError);
  fixture.componentRef.setInput('messageKey', 'booking.loadError');
  fixture.componentRef.setInput('canRetry', canRetry);
  await fixture.whenStable();
  return fixture;
}

describe('LoadError', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('says what failed, retries and offers WhatsApp', async () => {
    const fixture = await render('https://wa.me/51987654321', true);
    const root = fixture.nativeElement as HTMLElement;
    let retried = 0;
    fixture.componentInstance.retry.subscribe(() => retried++);

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('availability');
    root.querySelector('button')?.click();
    expect(retried).toBe(1);
    expect(root.querySelector('a')?.getAttribute('href')).toBe('https://wa.me/51987654321');
  });

  it('shows no buttons without a retry or a real WhatsApp number', async () => {
    const root = (await render(null, false)).nativeElement as HTMLElement;

    expect(root.querySelector('[role="alert"]')).not.toBeNull();
    expect(root.querySelectorAll('button, a')).toHaveLength(0);
  });
});
