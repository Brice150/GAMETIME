import { Routes } from '@angular/router';

export const ADMIN_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'joueurs' },
  {
    path: 'joueurs',
    loadComponent: () =>
      import('./admin-players/admin-players.component').then(
        (m) => m.AdminPlayersComponent,
      ),
  },
  {
    path: 'joueurs/:uid',
    loadComponent: () =>
      import('./admin-player/admin-player.component').then(
        (m) => m.AdminPlayerComponent,
      ),
  },
  // Les parties sont un sous-onglet de Joueurs.
  { path: 'parties', redirectTo: 'joueurs?vue=parties' },
  {
    path: 'analytics',
    loadComponent: () =>
      import('./admin-analytics/admin-analytics.component').then(
        (m) => m.AdminAnalyticsComponent,
      ),
  },
  {
    path: 'marketing',
    loadComponent: () =>
      import('./admin-marketing/admin-marketing.component').then(
        (m) => m.AdminMarketingComponent,
      ),
  },
  {
    path: 'publicite',
    loadComponent: () =>
      import('./admin-ads/admin-ads.component').then(
        (m) => m.AdminAdsComponent,
      ),
  },
  {
    path: 'support',
    loadComponent: () =>
      import('./admin-support/admin-support.component').then(
        (m) => m.AdminSupportComponent,
      ),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'suggestions' },
      {
        path: 'suggestions',
        loadComponent: () =>
          import('./admin-support/admin-tickets.component').then(
            (m) => m.AdminTicketsComponent,
          ),
      },
      {
        path: 'avis',
        loadComponent: () =>
          import('./admin-support/admin-reviews.component').then(
            (m) => m.AdminReviewsComponent,
          ),
      },
      {
        path: 'messages',
        loadComponent: () =>
          import('./admin-support/admin-messages.component').then(
            (m) => m.AdminMessagesComponent,
          ),
      },
    ],
  },
  {
    path: 'sante',
    loadComponent: () =>
      import('./admin-health/admin-health.component').then(
        (m) => m.AdminHealthComponent,
      ),
  },
  // L'ancien onglet Systeme vit dans Parametres > Application.
  { path: 'systeme', redirectTo: '/parametres?rubrique=application' },
  { path: '**', redirectTo: 'joueurs' },
];
