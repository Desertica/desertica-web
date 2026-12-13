import { ElementRef, inject } from '@angular/core';
import { SmoothScroll } from '../animation/smooth-scroll';

const INVALID = '.ng-invalid:not(form, fieldset, div)';
const FOCUSABLE = 'input, select, textarea, button, [tabindex]:not([tabindex="-1"])';

/**
 * For every form (docs/ESTANDAR-VISUAL.md §6): after a submit with errors, put the cursor on the
 * first field with an error and bring it into view if it is off screen. Call it in an injection
 * context; the returned function searches the component, or `root` when given.
 */
export function injectFocusFirstInvalid(): (root?: ParentNode | null) => void {
  const host: HTMLElement = inject(ElementRef).nativeElement;
  const scroll = inject(SmoothScroll);

  return (root) => {
    // a tick later: error messages and a step change render first
    setTimeout(() => {
      const invalid = (root ?? host).querySelector<HTMLElement>(INVALID);
      if (!invalid) {
        return;
      }

      const field = invalid.matches(FOCUSABLE) ? invalid : (invalid.querySelector<HTMLElement>(FOCUSABLE) ?? invalid);
      field.focus({ preventScroll: true });
      const box = field.closest<HTMLElement>('[hlmField]') ?? field;
      const { top, bottom } = box.getBoundingClientRect();
      // 96px: under the fixed header, same offset SmoothScroll uses
      if (top < 96 || bottom > window.innerHeight) {
        scroll.scrollToElement(box);
      }
    });
  };
}
