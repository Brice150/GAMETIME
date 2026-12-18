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
  {
    path: 'parties',
    loadComponent: () =>
      import('./admin-games/admin-games.component').then(
        (m) => m.AdminGamesComponent,
      ),
  },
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
    ],
  },
  {
    path: 'sante',
    loadComponent: () =>
      import('./admin-health/admin-health.component').then(
        (m) => m.AdminHealthComponent,
      ),
  },
  {
    path: 'systeme',
    loadComponent: () =>
      import('./admin-system/admin-system.component').then(
        (m) => m.AdminSystemComponent,
      ),
  },
  { path: '**', redirectTo: 'joueurs' },
];
