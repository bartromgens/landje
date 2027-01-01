import menu from '../../public/content/menu.json';

export interface MenuPage {
  path: string;
  label: string;
  /** The pages below this one. */
  children?: MenuPage[];
}

/**
 * The pages in menu order. The backend reads the same file for the links in the HTML it sends
 * (api/page_text.py). Add a new page there.
 */
export const MENU: MenuPage[] = menu.pages;
