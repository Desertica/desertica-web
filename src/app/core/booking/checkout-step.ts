import { Injectable, signal } from '@angular/core';

/** The checkout step on screen, so the checkout header can show it; `null` on pages without steps. */
@Injectable({ providedIn: 'root' })
export class CheckoutStep {
  readonly current = signal<1 | 2 | null>(null);
}
