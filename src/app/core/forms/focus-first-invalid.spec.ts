import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { SmoothScroll } from '../animation/smooth-scroll';
import { injectFocusFirstInvalid } from './focus-first-invalid';

@Component({
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <input id="ok" [formControl]="ok" />
    <div hlmField><input id="bad" [formControl]="bad" /></div>
    <input id="bad-too" [formControl]="badToo" />
  `,
})
class Host {
  readonly ok = new FormControl('filled', Validators.required);
  readonly bad = new FormControl('', Validators.required);
  readonly badToo = new FormControl('', Validators.required);
  readonly focusFirstInvalid = injectFocusFirstInvalid();
}

describe('injectFocusFirstInvalid', () => {
  it('focuses the first field with an error, after the errors render', async () => {
    const scrollToElement = vi.fn();
    TestBed.configureTestingModule({ providers: [{ provide: SmoothScroll, useValue: { scrollToElement } }] });
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();

    fixture.componentInstance.focusFirstInvalid();
    expect(document.activeElement?.id).not.toBe('bad');
    await new Promise((resolve) => setTimeout(resolve));

    expect(document.activeElement?.id).toBe('bad');
    fixture.nativeElement.remove();
  });

  it('does nothing when every field is valid', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: SmoothScroll, useValue: { scrollToElement: vi.fn() } }] });
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.bad.setValue('x');
    fixture.componentInstance.badToo.setValue('x');
    await fixture.whenStable();

    fixture.componentInstance.focusFirstInvalid();
    await new Promise((resolve) => setTimeout(resolve));

    expect(document.activeElement).toBe(document.body);
  });
});
