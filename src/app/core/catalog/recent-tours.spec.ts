import { TestBed } from '@angular/core/testing';
import { RecentTours } from './recent-tours';

describe('RecentTours', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the newest tour first, without repeats, and stores it', () => {
    const recent = TestBed.inject(RecentTours);
    recent.add('dune-buggy');
    recent.add('ballestas');
    recent.add('dune-buggy');
    expect(recent.ids()).toEqual(['dune-buggy', 'ballestas']);
    expect(JSON.parse(localStorage.getItem('desertica-recent-tours')!)).toEqual(['dune-buggy', 'ballestas']);
  });

  it('ignores a broken stored value', () => {
    localStorage.setItem('desertica-recent-tours', '{nope');
    const recent = TestBed.inject(RecentTours);
    recent.add('ballestas');
    expect(recent.ids()).toEqual(['ballestas']);
  });
});
