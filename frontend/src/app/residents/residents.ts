import { DOCUMENT, Location } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router } from '@angular/router';
import waarneming from '../../../public/content/waarneming.md' with { loader: 'text' };
import { FadeIn } from '../fade-in';
import { parsePageText } from '../page-text';
import { openViewer } from '../photo-viewer/photo-viewer';
import { largestImage, Photo, Photos, photoSrcset, photoUrl } from '../photos';
import { showHeading } from '../show-heading';
import { ResidentsFile } from './residents-file';

/** How often the address follows the scrolling, and how long a glide may pause. In ms. */
export const FOLLOW_DELAY = 200;
/** How long "Link gekopieerd" stays. In ms. */
const COPIED_DELAY = 3000;

/**
 * The species on the land, from bewoners.md, and links to the lists on Waarneming.nl. Each group
 * has an address, /bewoners/<group>, that opens the page there and follows the visitor.
 */
@Component({
  imports: [FadeIn, MatIconModule],
  selector: 'app-residents',
  styleUrl: './residents.scss',
  templateUrl: './residents.html',
})
export class Residents {
  private readonly photos = inject(Photos);
  private readonly dialog = inject(MatDialog);
  private readonly document = inject(DOCUMENT);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly text = inject(ResidentsFile).text;

  protected readonly title = computed(() => this.text()?.title || 'Wie woont hier');
  protected readonly introduction = computed(() => this.text()?.introduction ?? []);
  /** The groups, each species with its photo from photos.json, when that exists. */
  protected readonly groups = computed(() =>
    (this.text()?.groups ?? []).map((group) => {
      const species = group.species.map((species) => {
        const found = this.photos.find(species.photo?.id ?? null);
        return {
          ...species,
          // The description in bewoners.md is what the photo shows on this page.
          image: found && { ...found, alt: species.photo!.description || found.alt },
          // Keeps the space of the photo until photos.json says whether it exists.
          waiting: !!species.photo && !this.photos.loaded(),
        };
      });
      return {
        ...group,
        species,
        /** The photo on the tile of the group. */
        photo: species.find((one) => one.image)?.image,
        count: `${species.length} ${species.length === 1 ? 'soort' : 'soorten'}`,
      };
    }),
  );
  /** Every photo on the page, to swipe through. */
  private readonly series = computed(() =>
    this.groups().flatMap((group) => group.species.flatMap((species) => species.image ?? [])),
  );
  protected readonly srcset = photoSrcset;
  protected readonly waarneming = parsePageText(waarneming);

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('top');
  private readonly overview = viewChild<ElementRef<HTMLElement>>('overview');
  /** Whether the overview is out of view, which shows the button that goes back to it. */
  protected readonly away = signal(false);
  /** The group whose link has just been copied, and whether that worked. */
  protected readonly copied = signal<{ id: string; text: string } | null>(null);

  /** The page is scrolling to a place that was asked for, whose address is already set. */
  private gliding = false;
  private settling?: ReturnType<typeof setTimeout>;
  private following?: ReturnType<typeof setTimeout>;
  private forgetting?: ReturnType<typeof setTimeout>;

  constructor() {
    const injector = inject(Injector);
    const group = inject(ActivatedRoute).snapshot.paramMap.get('group');
    // Going back, the app returns to where the visitor was (app.ts).
    if (group && this.router.currentNavigation()?.trigger !== 'popstate') {
      const opening = effect(() => {
        if (this.groups().some((one) => one.id === group)) {
          opening.destroy();
          afterNextRender(
            () => {
              this.glide();
              showHeading(this.document, group);
            },
            { injector },
          );
        }
      });
    }

    // <main> scrolls, and its scroll events only reach the document on the way down.
    const scrolled = () => this.scrolled();
    this.document.addEventListener('scroll', scrolled, { capture: true, passive: true });
    // The visitor taking over ends a glide.
    const inputs = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    const taken = () => (this.gliding = false);
    for (const input of inputs) {
      this.document.addEventListener(input, taken, { capture: true, passive: true });
    }
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('scroll', scrolled, { capture: true });
      for (const input of inputs) {
        this.document.removeEventListener(input, taken, { capture: true });
      }
      clearTimeout(this.settling);
      clearTimeout(this.following);
      clearTimeout(this.forgetting);
    });
  }

  protected src(photo: Photo): string {
    return photoUrl(largestImage(photo));
  }

  protected open(photo: Photo): void {
    openViewer(this.dialog, this.series(), this.series().indexOf(photo));
  }

  /** Scrolls to a group. A click that opens a new tab keeps doing that. */
  protected jump(event: MouseEvent, id: string): void {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault();
      this.replaceAddress(`/bewoners/${id}`);
      this.glide();
      showHeading(this.document, id, this.behavior());
    }
  }

  protected up(): void {
    const overview = this.overview()?.nativeElement;
    this.replaceAddress('/bewoners');
    this.glide();
    overview?.scrollIntoView({ behavior: this.behavior() });
    overview?.focus({ preventScroll: true });
  }

  /** Opens the share menu of a phone, and copies the address elsewhere. */
  protected async share(group: { id: string; title: string }): Promise<void> {
    const url = `${this.document.location.origin}/bewoners/${group.id}`;
    const view = this.document.defaultView!;
    if (view.matchMedia?.('(pointer: coarse)').matches && view.navigator.share) {
      try {
        await view.navigator.share({ title: `${group.title} · ${this.title()}`, url });
        return;
      } catch (error) {
        // The visitor closed the menu. After another failure the address is copied.
        if ((error as Error).name === 'AbortError') {
          return;
        }
      }
    }
    let text = 'Link gekopieerd';
    try {
      await view.navigator.clipboard.writeText(url);
    } catch {
      text = 'Kopiëren is niet gelukt';
    }
    this.copied.set({ id: group.id, text });
    clearTimeout(this.forgetting);
    this.forgetting = setTimeout(() => this.copied.set(null), COPIED_DELAY);
  }

  private behavior(): ScrollBehavior {
    const reduced = this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
    return reduced?.matches ? 'auto' : 'smooth';
  }

  /** Leaves the address alone until the scrolling that follows has stopped. */
  private glide(): void {
    this.gliding = true;
    clearTimeout(this.settling);
    // Longer than FOLLOW_DELAY, so that the last look at a glide still leaves the address alone.
    this.settling = setTimeout(() => (this.gliding = false), FOLLOW_DELAY * 1.5);
  }

  private scrolled(): void {
    if (this.gliding) {
      this.glide();
    }
    this.following ??= setTimeout(() => {
      this.following = undefined;
      this.look();
    }, FOLLOW_DELAY);
  }

  /** Sees what is on the screen: whether to offer the way up, and which address fits. */
  private look(): void {
    const main = this.host.closest('main');
    const top = main?.getBoundingClientRect().top ?? 0;
    const height = main?.clientHeight || this.document.defaultView!.innerHeight;
    const overview = this.overview()?.nativeElement;
    // Without an overview the title marks the top of the page.
    const passed = (overview ?? this.heading().nativeElement).getBoundingClientRect().bottom <= top;
    this.away.set(!!overview && passed);
    if (this.gliding || !this.groups().length) {
      return;
    }
    const group = passed
      ? this.groups()
          .filter((one) => {
            const heading = this.document.getElementById(one.id);
            return heading && heading.getBoundingClientRect().top <= top + height * 0.4;
          })
          .pop()
      : undefined;
    this.replaceAddress(group ? `/bewoners/${group.id}` : '/bewoners');
  }

  /**
   * Changes the address without the router: nothing scrolls or loads, it is no new page view, and
   * the back button still leaves the page in one step.
   */
  private replaceAddress(path: string): void {
    const now = this.location.path().split('?')[0];
    // Not while leaving the page: the address may already be that of the next one.
    if (this.router.currentNavigation() || !/^\/bewoners(\/|$)/.test(now) || now === path) {
      return;
    }
    // With the state, by which the app knows where the visitor was (app.ts).
    this.location.replaceState(path, '', this.location.getState());
  }
}
