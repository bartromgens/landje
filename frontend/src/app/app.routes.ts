import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, ResolveFn, Routes } from '@angular/router';
import { map } from 'rxjs';
import achtergrondFile from '../../../docs/achtergrond.md' with { loader: 'file' };
import beheerplanFile from '../../../docs/beheerplan.md' with { loader: 'file' };
import bodemFile from '../../../docs/bodem.md' with { loader: 'file' };
import waterFile from '../../../docs/water.md' with { loader: 'file' };
import { Gallery } from './gallery/gallery';
import { Home } from './home/home';
import { LogEntry } from './log-entry/log-entry';
import { Logbook } from './logbook/logbook';
import { LogbookEntries } from './logbook-entries';
import { Login } from './login/login';
import { Plan } from './plan/plan';
import { Residents } from './residents/residents';
import { Status } from './status/status';

/**
 * A page for a document in `docs/`. The page and the text load only when someone opens it.
 * `file` makes the build copy the document to media/, where the backend reads it to put the
 * text in the HTML (backend/api/page_text.py).
 */
const docPage = (path: string, title: string, file: string, markdown: ResolveFn<string>) => ({
  path,
  title: `${title} · Landje Beesd`,
  loadComponent: () => import('./doc-page/doc-page').then((m) => m.DocPage),
  data: { file },
  resolve: { markdown },
});

export const routes: Routes = [
  { path: '', component: Home, title: 'Landje Beesd' },
  { path: 'plan', component: Plan, title: 'Het plan · Landje Beesd' },
  docPage('plan/beheerplan', 'Beheerplan', beheerplanFile, () =>
    import('../../../docs/beheerplan.md', { with: { loader: 'text' } }).then((m) => m.default),
  ),
  docPage('plan/bodem', 'Bodem', bodemFile, () =>
    import('../../../docs/bodem.md', { with: { loader: 'text' } }).then((m) => m.default),
  ),
  docPage('plan/water', 'Water en poelen', waterFile, () =>
    import('../../../docs/water.md', { with: { loader: 'text' } }).then((m) => m.default),
  ),
  {
    path: 'plan/hoogte',
    title: 'Hoogte en planten · Landje Beesd',
    loadComponent: () =>
      import('./plan/height-profile/height-profile').then((m) => m.HeightProfile),
  },
  docPage('achtergrond', 'Achtergrond', achtergrondFile, () =>
    import('../../../docs/achtergrond.md', { with: { loader: 'text' } }).then((m) => m.default),
  ),
  { path: 'logboek', component: Logbook, title: 'Logboek · Landje Beesd' },
  {
    path: 'logboek/:slug',
    component: LogEntry,
    title: (route: ActivatedRouteSnapshot) =>
      inject(LogbookEntries)
        .title(route.params['slug'] as string)
        .pipe(map((title) => `${title} · Landje Beesd`)),
  },
  { path: 'fotos', component: Gallery, title: "Foto's · Landje Beesd" },
  { path: 'bewoners', component: Residents, title: 'Wie woont hier · Landje Beesd' },
  // The same page, opened at a group.
  { path: 'bewoners/:group', component: Residents, title: 'Wie woont hier · Landje Beesd' },
  // Not linked from the navigation: visitors never need these two.
  { path: 'status', component: Status, title: 'Status · Landje Beesd' },
  { path: 'login', component: Login, title: 'Inloggen · Landje Beesd' },
  { path: '**', redirectTo: '' },
];
