import { ResolveFn, Routes } from '@angular/router';
import { Gallery } from './gallery/gallery';
import { Home } from './home/home';
import { Login } from './login/login';
import { Plan } from './plan/plan';
import { Status } from './status/status';

/** A page for a document in `docs/`. The page and the text load only when someone opens it. */
const docPage = (path: string, title: string, markdown: ResolveFn<string>) => ({
  path,
  title: `${title} · Landje Beesd`,
  loadComponent: () => import('./doc-page/doc-page').then((m) => m.DocPage),
  resolve: { markdown },
});

export const routes: Routes = [
  { path: '', component: Home, title: 'Landje Beesd' },
  { path: 'plan', component: Plan, title: 'Het plan · Landje Beesd' },
  docPage('plan/beheerplan', 'Beheerplan', () =>
    import('../../../docs/beheerplan.md', { with: { loader: 'text' } }).then((m) => m.default),
  ),
  docPage('plan/bodem', 'Bodem', () =>
    import('../../../docs/bodem.md', { with: { loader: 'text' } }).then((m) => m.default),
  ),
  docPage('plan/water', 'Water en poelen', () =>
    import('../../../docs/water.md', { with: { loader: 'text' } }).then((m) => m.default),
  ),
  { path: 'fotos', component: Gallery, title: "Foto's · Landje Beesd" },
  // Not linked from the navigation: visitors never need these two.
  { path: 'status', component: Status, title: 'Status · Landje Beesd' },
  { path: 'login', component: Login, title: 'Inloggen · Landje Beesd' },
  { path: '**', redirectTo: '' },
];
