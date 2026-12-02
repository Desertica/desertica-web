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

export type CulqiGlobals = {
  Checkout: CulqiCheckoutConstructor;
  threeDS: Culqi3DS;
  /** The site's mark for Culqi's banner, as a data URL; missing if it could not be read. */
  logo?: string;
};

/** Square PNG: Culqi draws neither SVG nor an image it cannot fetch from its own frame. */
export const CULQI_LOGO_SRC = '/brand/mark-checkout.png';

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
    const [logo] = await Promise.all([
      this.logo(),
      loadScript(this.document, CULQI_CHECKOUT_SRC),
      loadScript(this.document, CULQI_3DS_SRC),
    ]);
    const view = this.document.defaultView as CulqiWindow | null;
    if (!view?.CulqiCheckout || !view.Culqi3DS) {
      throw new Error('culqi_unavailable');
    }

    return { Checkout: view.CulqiCheckout, threeDS: view.Culqi3DS, logo };
  }

  /**
   * The mark inlined as a data URL: Culqi's frame (https) does not load an image from an http
   * origin such as localhost, and a data URL shows the same everywhere. Without it Culqi shows its own.
   */
  private async logo(): Promise<string | undefined> {
    try {
      const response = await fetch(CULQI_LOGO_SRC);
      if (!response.ok) {
        return undefined;
      }
      const blob = await response.blob();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    } catch {
      return undefined;
    }
  }
}
