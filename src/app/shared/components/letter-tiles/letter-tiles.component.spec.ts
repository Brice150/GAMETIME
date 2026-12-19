import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { LetterTilesComponent } from './letter-tiles.component';

describe('LetterTilesComponent', () => {
  async function build(inputs: Record<string, unknown>): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      imports: [LetterTilesComponent],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(LetterTilesComponent);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('ecrit le mot en capitales, une case par lettre', async () => {
    const element = await build({ word: 'Time' });

    const letters = Array.from(element.querySelectorAll('.tile')).map((tile) =>
      tile.textContent?.trim(),
    );
    expect(letters).toEqual(['T', 'I', 'M', 'E']);
    expect(element.getAttribute('aria-label')).toBe('Time');
  });

  it('enchaine les cases apres celles du mot precedent', async () => {
    const element = await build({ word: 'Time', offset: 4, tone: 'accent' });
    const first = element.querySelector('.tile') as HTMLElement;

    expect(first.style.getPropertyValue('--i')).toBe('4');
    expect(element.classList.contains('tone-accent')).toBe(true);
  });
});
