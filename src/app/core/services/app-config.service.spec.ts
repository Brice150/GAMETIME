import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Firestore } from '@angular/fire/firestore';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdConfigService } from './ad-config.service';
import { AppConfigService } from './app-config.service';

const docs: Record<string, unknown> = {};
const getDoc = vi.fn((ref: { path: string }) =>
  docs[ref.path] instanceof Error
    ? Promise.reject(docs[ref.path])
    : Promise.resolve({
        data: () => docs[ref.path],
        exists: () => docs[ref.path] !== undefined,
      }),
);

vi.mock('@angular/fire/firestore', () => ({
  Firestore: class {},
  doc: (_firestore: unknown, path: string) => ({ path }),
  getDoc: (ref: { path: string }) => getDoc(ref),
}));

const flush = () => new Promise((resolve) => setTimeout(resolve));

describe('AppConfigService', () => {
  function build(options: { server?: boolean; firestore?: boolean } = {}) {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PLATFORM_ID,
          useValue: options.server ? 'server' : 'browser',
        },
        ...(options.firestore === false
          ? []
          : [{ provide: Firestore, useValue: {} }]),
      ],
    });
    return TestBed.inject(AppConfigService);
  }

  beforeEach(() => {
    getDoc.mockClear();
    for (const key of Object.keys(docs)) delete docs[key];
  });

  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('lit l annonce et la publicite au demarrage', async () => {
    docs['config/app'] = { mode: 'banner', banner: { text: 'Hello' } };
    docs['config/ads'] = { enabled: true, client: 'ca-pub-1' };
    const service = build();
    service.init();
    await flush();

    expect(service.loaded()).toBe(true);
    expect(service.banner()).toEqual({ text: 'Hello', level: 'info' });
    expect(service.maintenance()).toBe(false);
    expect(service.maintenanceEndsAt()).toBeNull();
    expect(TestBed.inject(AdConfigService).enabled()).toBe(true);
  });

  it('garde les valeurs par defaut si la lecture echoue', async () => {
    docs['config/app'] = new Error('refus');
    docs['config/ads'] = new Error('refus');
    const service = build();
    service.init();
    await flush();
    expect(service.loaded()).toBe(true);
    expect(service.config().mode).toBe('none');
  });

  it('ne lit rien au prerendu ni sans Firestore', () => {
    build({ server: true }).init();
    expect(getDoc).not.toHaveBeenCalled();
    TestBed.resetTestingModule();

    const service = build({ firestore: false });
    service.init();
    expect(service.loaded()).toBe(true);
    expect(getDoc).not.toHaveBeenCalled();
  });

  it('relit la configuration a la fin prevue de la maintenance', async () => {
    vi.useFakeTimers();
    const service = build();
    service.set({
      mode: 'maintenance',
      banner: null,
      maintenanceEndsAt: Date.now() + 60_000,
    });
    expect(service.maintenance()).toBe(true);
    expect(service.maintenanceEndsAt()).toBeGreaterThan(Date.now());
    expect(service.banner()).toBeNull();

    vi.advanceTimersByTime(61_000);
    expect(getDoc).toHaveBeenCalled();
  });

  it('decoupe une attente trop longue pour un seul minuteur', () => {
    vi.useFakeTimers();
    const service = build();
    service.set({
      mode: 'maintenance',
      banner: null,
      maintenanceEndsAt: Date.now() + 40 * 24 * 60 * 60 * 1000,
    });
    vi.advanceTimersByTime(2 ** 31 - 1);
    expect(getDoc).not.toHaveBeenCalled();
    expect(service.maintenance()).toBe(true);
  });
});
