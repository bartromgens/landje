import { Routes } from '@angular/router';
import { Home } from './home/home';
import { Login } from './login/login';

export const routes: Routes = [
  { path: '', component: Home, title: 'Landje' },
  // Not linked from the navigation: visitors never need to log in.
  { path: 'login', component: Login, title: 'Inloggen · Landje' },
  { path: '**', redirectTo: '' },
];
