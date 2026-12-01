import { Pipe, PipeTransform } from '@angular/core';
import type { AppLocale } from '../i18n/catalogs';
import { formatMoney } from './format';

/** `{{ 45 | price: 'USD' : i18n.locale() }}` → `US$ 45`: an amount in major units, in the site's one price format. */
@Pipe({ name: 'price' })
export class PricePipe implements PipeTransform {
  transform(amount: number, currency: string, locale: AppLocale): string {
    return formatMoney(Math.round(amount * 100), currency, locale);
  }
}
