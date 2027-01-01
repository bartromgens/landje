import { TestBed } from '@angular/core/testing';
import { PageAddress } from './page-address';

const canonical = () => document.querySelector('link[rel="canonical"]')?.getAttribute('href');
const robots = () => document.querySelector('meta[name="robots"]')?.getAttribute('content');

describe('PageAddress', () => {
  let address: PageAddress;

  beforeEach(() => {
    address = TestBed.inject(PageAddress);
  });

  afterEach(() => {
    document.querySelector('link[rel="canonical"]')?.remove();
    document.querySelector('meta[name="robots"]')?.remove();
  });

  it.each([
    ['/', 'https://landjebeesd.nl/'],
    ['/?van=app', 'https://landjebeesd.nl/'],
    ['/plan/water#poelen', 'https://landjebeesd.nl/plan/water'],
    ['/fotos/?a=1', 'https://landjebeesd.nl/fotos'],
    ['/logboek/2026-10-30', 'https://landjebeesd.nl/logboek/2026-10-30'],
    ['/bewoners/vlinders', 'https://landjebeesd.nl/bewoners'],
  ])('gives %s its official address, without noindex', (url, expected) => {
    address.hide();
    address.show(url);
    expect(canonical()).toBe(expected);
    expect(robots()).toBeUndefined();
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
  });

  it.each(['/login', '/status', '/status/?a=1'])('keeps %s out of search engines', (url) => {
    address.show('/plan');
    address.show(url);
    expect(robots()).toBe('noindex');
    expect(canonical()).toBeUndefined();
    expect(document.querySelectorAll('meta[name="robots"]')).toHaveLength(1);
  });
});
