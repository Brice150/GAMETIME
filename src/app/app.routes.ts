import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { noUserGuard } from './core/guards/no-user.guard';
import { playerAreaGuard } from './core/guards/player-area.guard';
import { userGuard } from './core/guards/user.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./welcome/welcome.component').then((m) => m.WelcomeComponent),
    canActivate: [noUserGuard],
  },
  {
    path: 'connexion',
    loadComponent: () =>
      import('./connexion/connexion.component').then(
        (m) => m.ConnexionComponent,
      ),
    canActivate: [noUserGuard],
  },
  {
    path: 'accueil',
    loadComponent: () =>
      import('./home/home.component').then((m) => m.HomeComponent),
    canActivate: [userGuard, playerAreaGuard],
  },
  {
    path: 'parametres',
    loadComponent: () =>
      import('./parameters/parameters.component').then(
        (m) => m.ParametersComponent,
      ),
    // Ouverte au compte admin : ses reglages (application, transfert,
    // apparence...) vivent ici, comme ceux des joueurs.
    canActivate: [userGuard],
  },
  {
    path: 'classement',
    loadComponent: () =>
      import('./ranking/ranking.component').then((m) => m.RankingComponent),
    canActivate: [userGuard, playerAreaGuard],
  },
  {
    path: 'succes',
    loadComponent: () =>
      import('./success/success.component').then((m) => m.SuccessComponent),
    canActivate: [userGuard, playerAreaGuard],
  },
  {
    path: 'room/:id',
    loadComponent: () =>
      import('./room/room.component').then((m) => m.RoomComponent),
    // Ouverte au compte admin : il rejoint une room depuis l'administration.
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
  // Les suggestions se proposent et se votent depuis Parametres > Badges.
  {
    path: 'suggestions',
    redirectTo: '/parametres?rubrique=badges',
    pathMatch: 'full',
  },
  // Sans garde : les documents legaux doivent rester lisibles par tous,
  // connectes ou non.
  {
    path: 'infos/:infoType',
    loadComponent: () =>
      import('./infos/infos.component').then((m) => m.InfosComponent),
  },
  // Ouverte a tous, connecte ou non, comme les documents legaux.
  {
    path: 'contact',
    loadComponent: () =>
      import('./contact/contact.component').then((m) => m.ContactComponent),
  },
  { path: '**', redirectTo: 'accueil', pathMatch: 'full' },
];
