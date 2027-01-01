import { MENU } from '../menu';

/** The pages below "Het plan", in the order of the menu, the pills and "Lees ook". */
export const BACKGROUND_PAGES = MENU.flatMap((page) => page.children ?? []);
