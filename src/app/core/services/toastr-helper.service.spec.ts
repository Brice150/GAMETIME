import { TestBed } from '@angular/core/testing';
import { toast } from 'ngx-sonner';
import type { Mock } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoggingService } from './logging.service';
import { ToastrHelperService } from './toastr-helper.service';

vi.mock('ngx-sonner', () => ({
  toast: { error: vi.fn(), info: vi.fn() },
}));

interface ToastOptions {
  description?: string;
  duration?: number;
  action?: { label: string; onClick: () => void };
  cancel?: { label: string; onClick: () => void };
  onDismiss?: () => void;
}

describe('ToastrHelperService', () => {
  let service: ToastrHelperService;
  let logError: Mock;

  /** Le dernier message d'erreur affiche au joueur. */
  function lastError(): string {
    const options = vi.mocked(toast.error).mock.lastCall![1] as ToastOptions;
    return options.description!;
  }

  beforeEach(() => {
    vi.mocked(toast.error).mockClear();
    vi.mocked(toast.info).mockClear();
    logError = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: LoggingService, useValue: { logError } }],
    });
    service = TestBed.inject(ToastrHelperService);
  });

  it('affiche une erreur sous le titre Erreur', () => {
    service.error('Boum');

    expect(toast.error).toHaveBeenCalledWith('Erreur', {
      description: 'Boum',
    });
  });

  it('affiche une information sous le titre demande', () => {
    service.info('Partie lancee', 'Salle');

    expect(toast.info).toHaveBeenCalledWith('Salle', {
      description: 'Partie lancee',
    });
  });

  it('traduit un code Firebase connu', () => {
    service.handleError({ code: 'auth/invalid-credential' });

    expect(lastError()).toBe('Identifiants incorrects');
  });

  it('reconnait un code porte par le message plutot que par le champ code', () => {
    service.handleError(new Error('Firebase: (auth/too-many-requests).'));

    expect(lastError()).toBe('Trop de tentatives, réessayez dans un instant');
  });

  it('remplace un code inconnu par un message generique', () => {
    service.handleError({ code: 'auth/quelque-chose-de-neuf' });

    expect(lastError()).toBe(
      'Une erreur est survenue, réessayez dans un instant',
    );
  });

  it('journalise toute erreur, meme celle qu il ne montre pas', () => {
    const error = { code: 'auth/popup-closed-by-user' };

    service.handleError(error);

    expect(logError).toHaveBeenCalledWith(error);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('tait un refus de droits venu d une ecoute coupee', () => {
    service.handleError({ code: 'permission-denied' });

    expect(toast.error).not.toHaveBeenCalled();
  });

  it('signale un refus de droits quand le joueur a clique pour agir', () => {
    service.handleError({ code: 'permission-denied' }, true);

    expect(lastError()).toBe(
      'Action refusée : droits insuffisants, reconnectez-vous puis réessayez',
    );
  });

  it('accepte une erreur sans code ni message', () => {
    service.handleError(undefined);

    expect(lastError()).toBe(
      'Une erreur est survenue, réessayez dans un instant',
    );
  });

  describe('proposition d installation', () => {
    /** Les options du toast d'installation affiche. */
    function prompt(): ToastOptions {
      return vi.mocked(toast.info).mock.lastCall![1] as ToastOptions;
    }

    it('reste affichee jusqu a ce que le joueur reponde', () => {
      service.installPrompt().subscribe();

      expect(toast.info).toHaveBeenCalledWith(
        'Installation',
        expect.objectContaining({ duration: Infinity }),
      );
    });

    it('rend install quand le joueur accepte', () => {
      const seen: string[] = [];
      let done = false;
      service.installPrompt().subscribe({
        next: (action) => seen.push(action),
        complete: () => (done = true),
      });

      prompt().action!.onClick();

      expect(seen).toEqual(['install']);
      expect(done).toBe(true);
    });

    it('rend never quand le joueur refuse pour de bon', () => {
      const seen: string[] = [];
      service.installPrompt().subscribe((action) => seen.push(action));

      prompt().cancel!.onClick();

      expect(seen).toEqual(['never']);
    });

    it('ne rend rien quand le joueur ferme le toast sans repondre', () => {
      const seen: string[] = [];
      let done = false;
      service.installPrompt().subscribe({
        next: (action) => seen.push(action),
        complete: () => (done = true),
      });

      prompt().onDismiss!();

      expect(seen).toEqual([]);
      expect(done).toBe(true);
    });
  });
});
