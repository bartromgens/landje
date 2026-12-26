import { Routes } from '@angular/router';
import { Gallery } from './gallery/gallery';
import { Home } from './home/home';
import { Login } from './login/login';
import { Plan } from './plan/plan';
import { Status } from './status/status';

export const routes: Routes = [
  { path: '', component: Home, title: 'Landje Beesd' },
  { path: 'plan', component: Plan, title: 'Het plan · Landje Beesd' },
  { path: 'fotos', component: Gallery, title: "Foto's · Landje Beesd" },
  // Not linked from the navigation: visitors never need these two.
  { path: 'status', component: Status, title: 'Status · Landje Beesd' },
  { path: 'login', component: Login, title: 'Inloggen · Landje Beesd' },
  { path: '**', redirectTo: '' },
];
