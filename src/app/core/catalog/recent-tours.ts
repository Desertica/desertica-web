import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, afterNextRender, inject, signal } from '@angular/core';

const KEY = 'desertica-recent-tours';
const MAX = 6;

/** Tours the visitor opened, newest first, kept in localStorage so the empty cart can offer them again. */
@Injectable({ providedIn: 'root' })
export class RecentTours {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  /** Empty on the server and on the first render; filled after hydration so the page does not mismatch. */
  readonly ids = signal<readonly string[]>([]);

  constructor() {
    afterNextRender(() => this.ids.set(this.read()));
  }

  add(id: string): void {
    if (!this.browser) {
      return;
    }

    const next = [id, ...this.read().filter((seen) => seen !== id)].slice(0, MAX);
    this.ids.set(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // storage full or blocked: the list just lives for this page
    }
  }

  private read(): string[] {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string').slice(0, MAX) : [];
    } catch {
      return [];
    }
  }
}
