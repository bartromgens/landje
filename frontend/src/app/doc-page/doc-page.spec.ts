import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { testProviders } from '../testing';
import { DocPage } from './doc-page';

const markdown =
  '# Plan\n\nZie [water](water.md) en [site](https://example.org/).\n\n## Poelen\n\nx';

describe('DocPage', () => {
  let fixture: ComponentFixture<DocPage>;
  let element: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [DocPage],
      providers: [testProviders, { provide: ActivatedRoute, useValue: { data: of({ markdown }) } }],
    });
    fixture = TestBed.createComponent(DocPage);
    element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const click = (selector: string, init: MouseEventInit = {}) => {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
    element.querySelector(selector)?.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it('shows the title, the text and a table of contents', () => {
    expect(element.querySelector('h1')?.textContent).toBe('Plan');
    expect(element.querySelector('nav a')?.textContent.trim()).toBe('Poelen');
    expect(element.querySelector('h2')?.id).toBe('poelen');
  });

  it('scrolls to a section from the table of contents', () => {
    document.body.append(element);
    const heading = element.querySelector('h2')!;
    heading.scrollIntoView = vi.fn();
    expect(click('nav a')).toBe(true);
    expect(heading.scrollIntoView).toHaveBeenCalled();
  });

  it('opens other documents inside the site, and leaves other links to the browser', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    // Keeps the test browser from following the links that are left to it.
    element.addEventListener('click', (event) => event.preventDefault());
    click('a[href="/plan/water"]');
    expect(navigate).toHaveBeenCalledWith('/plan/water');
    click('a[href="/plan/water"]', { ctrlKey: true });
    click('a[href^="https:"]');
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});
