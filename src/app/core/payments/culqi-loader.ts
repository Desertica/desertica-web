import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { loadScript } from './third-party-script';

export const CULQI_CHECKOUT_SRC = 'https://js.culqi.com/checkout-js';
export const CULQI_3DS_SRC = 'https://3ds.culqi.com';

/** One Checkout Custom window: built for one amount, opened once (docs.culqi.com, checkout-custom). */
export type CulqiCheckout = {
  open(): void;
  close(): void;
  /** Culqi calls this when the window yields a token or an error. */
  culqi?: () => void;
  token?: { id: string; email: string };
  error?: { user_message?: string; merchant_message?: string };
};

export type CulqiCheckoutConfig = {
  settings: { title: string; currency: string; amount: number };
  client?: { email?: string };
  options: Record<string, unknown>;
  appearance?: Record<string, unknown>;
};

export type CulqiCheckoutConstructor = new (
  publicKey: string,
  config: CulqiCheckoutConfig,
) => CulqiCheckout;

/** The slice of `Culqi3DS` that this site uses. */
export type Culqi3DS = {
  publicKey: string;
  options: Record<string, unknown>;
  /** `currency` is `PEN` (Culqi's default) or `USD`; `totalAmount` in minor units. */
  settings: {
    charge: { totalAmount: number; returnUrl: string; currency: 'PEN' | 'USD' };
    card: { email: string };
  };
  generateDevice(): Promise<string | undefined>;
  initAuthentication(tokenId: string): void;
  reset(): void;
};

export type CulqiGlobals = { Checkout: CulqiCheckoutConstructor; threeDS: Culqi3DS };

type CulqiWindow = Window & {
  CulqiCheckout?: CulqiCheckoutConstructor;
  Culqi3DS?: Culqi3DS;
};

/**
 * Loads Culqi Checkout Custom and Culqi 3DS when the visitor reaches the payment step. Card data
 * is typed into Culqi's own window and goes straight to Culqi: this site only ever sees the
 * resulting token.
 */
@Injectable({ providedIn: 'root' })
export class CulqiLoader {
  private readonly document = inject(DOCUMENT);

  async load(): Promise<CulqiGlobals> {
    await Promise.all([
      loadScript(this.document, CULQI_CHECKOUT_SRC),
      loadScript(this.document, CULQI_3DS_SRC),
    ]);
    const view = this.document.defaultView as CulqiWindow | null;
    if (!view?.CulqiCheckout || !view.Culqi3DS) {
      throw new Error('culqi_unavailable');
    }

    return { Checkout: view.CulqiCheckout, threeDS: view.Culqi3DS };
  }
}
