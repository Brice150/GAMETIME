import { EnvironmentProviders, Provider, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  buildPlayer,
  overrideProvider as override,
} from '../../testing/test-providers';
import { Player } from '../core/interfaces/player';
import { PlayerService } from '../core/services/player.service';
import { ToastrHelperService } from '../core/services/toastr-helper.service';
import { SuccessComponent } from './success.component';

const withPlayer = (player: Player | null): Provider =>
  override(PlayerService, {
    currentPlayerSig: signal(player),
    playerReady$: of(player),
  });

describe('SuccessComponent', () => {
  async function build(
    extra: (Provider | EnvironmentProviders)[] = [],
  ): Promise<ComponentFixture<SuccessComponent>> {
    await TestBed.configureTestingModule({
      imports: [SuccessComponent],
      providers: appTestProviders(extra),
    }).compileComponents();

    const fixture = TestBed.createComponent(SuccessComponent);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('affiche les succes une fois la fiche connue', async () => {
    const fixture = await build();
    const page = fixture.componentInstance;

    expect(page.loading()).toBe(false);
    expect(page.medals()).toBe(6);
    expect(page.views().length).toBeGreaterThan(8);
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Vos succès');
    expect(text).toContain('Maître du Motus');
    expect(text).toContain('À portée de main');
  });

  it('signale un echec de chargement de la fiche', async () => {
    const handleError = vi.fn();
    const fixture = await build([
      override(PlayerService, {
        playerReady$: throwError(() => new Error('refus')),
      }),
      override(ToastrHelperService, { handleError }),
    ]);

    expect(fixture.componentInstance.loading()).toBe(false);
    expect(handleError).toHaveBeenCalled();
  });

  it('additionne les points et compte les paliers par metal', async () => {
    const fixture = await build([
      withPlayer(
        buildPlayer({
          stats: [{ gameName: 'motus', medalsNumber: 120 }],
          gamesPlayed: 12,
          friendIds: ['a'],
        }),
      ),
    ]);
    const page = fixture.componentInstance;

    // Motus bronze + argent, collection bronze, parties bronze, amis bronze.
    expect(page.summary().points).toBe(10 + 25 + 10 + 10 + 10);
    expect(page.completion()).toBeGreaterThan(0);
    const counts = Object.fromEntries(
      page.tierCounts().map((tier) => [tier.key, tier.count]),
    );
    expect(counts).toEqual({ bronze: 4, argent: 1, or: 0, platine: 0 });
  });

  it('filtre par categorie', async () => {
    const fixture = await build();
    const page = fixture.componentInstance;

    page.filter.set('social');
    fixture.detectChanges();

    expect(page.visible().map((view) => view.key)).toEqual([
      'multijoueur',
      'amis',
    ]);
    expect(fixture.nativeElement.querySelectorAll('.achievement').length).toBe(
      2,
    );
  });

  it('met en avant les succes les plus proches', async () => {
    const fixture = await build([
      withPlayer(
        buildPlayer({
          stats: [{ gameName: 'drapeaux', medalsNumber: 24 }],
          friendIds: [],
        }),
      ),
    ]);

    expect(fixture.componentInstance.closest()[0].key).toBe(
      'maitrise-drapeaux',
    );
  });

  it('marque un succes termine', async () => {
    const fixture = await build([
      withPlayer(buildPlayer({ friendIds: Array(30).fill('x') })),
    ]);
    const page = fixture.componentInstance;
    const amis = page.views().find((view) => view.key === 'amis')!;

    expect(amis.completed).toBe(true);
    expect(page.levelKey(amis)).toBe('platine');
    expect(fixture.nativeElement.textContent).toContain(
      'tous les paliers débloqués',
    );
  });

  it('reste vide sans joueur', async () => {
    const fixture = await build([withPlayer(null)]);
    const page = fixture.componentInstance;

    expect(page.views()).toEqual([]);
    expect(page.medals()).toBe(0);
    expect(page.completion()).toBe(0);
    expect(page.closest()).toEqual([]);
  });

  it('accorde les unites et formate les nombres', async () => {
    const page = (await build()).componentInstance;
    const view = page.views()[0];

    expect(page.unitOf(view, 1)).toBe('médaille');
    expect(page.unitOf(view, 25)).toBe('médailles');
    expect(page.levelKey(view)).toBe('none');
    expect(page.format(2000)).toBe((2000).toLocaleString('fr-FR'));
  });
});
