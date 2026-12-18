import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { noUserGuard } from './core/guards/no-user.guard';
import { userGuard } from './core/guards/user.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./welcome/welcome.component').then((m) => m.WelcomeComponent),
    canActivate: [noUserGuard],
  },
  {
    path: 'accueil',
    loadComponent: () =>
      import('./home/home.component').then((m) => m.HomeComponent),
    canActivate: [userGuard],
  },
  {
    path: 'parametres',
    loadComponent: () =>
      import('./parameters/parameters.component').then(
        (m) => m.ParametersComponent,
      ),
    canActivate: [userGuard],
  },
  {
    path: 'classement',
    loadComponent: () =>
      import('./ranking/ranking.component').then((m) => m.RankingComponent),
    canActivate: [userGuard],
  },
  {
    path: 'room/:id',
    loadComponent: () =>
      import('./room/room.component').then((m) => m.RoomComponent),
    canActivate: [userGuard],
  },
  {
    path: 'admin',
    loadComponent: () =>
      import('./admin/admin.component').then((m) => m.AdminComponent),
    loadChildren: () =>
      import('./admin/admin.routes').then((m) => m.ADMIN_ROUTES),
    canActivate: [adminGuard],
  },
  {
    path: 'suggestions',
    loadComponent: () =>
      import('./suggestions/suggestions.component').then(
        (m) => m.SuggestionsComponent,
      ),
    canActivate: [userGuard],
  },
  // Sans garde : les documents legaux doivent rester lisibles par tous,
  // connectes ou non.
  {
    path: 'infos/:infoType',
    loadComponent: () =>
      import('./infos/infos.component').then((m) => m.InfosComponent),
  },
  { path: '**', redirectTo: 'accueil', pathMatch: 'full' },
];
