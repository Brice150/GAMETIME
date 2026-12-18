import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  TOAST_CLOSE_LABEL,
  ToasterLabelsDirective,
} from './toaster-labels.directive';

@Component({
  imports: [ToasterLabelsDirective],
  template: `<div appToasterLabels></div>`,
})
class HostComponent {}

describe('ToasterLabelsDirective', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();
  });

  it('traduit la croix des toasts ajoutés', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.nativeElement.querySelector('div') as HTMLElement;

    const button = document.createElement('button');
    button.setAttribute('data-close-button', '');
    button.setAttribute('aria-label', 'Close toast');
    host.appendChild(button);
    await new Promise((resolve) => setTimeout(resolve));

    expect(button.getAttribute('aria-label')).toBe(TOAST_CLOSE_LABEL);
    expect(button.getAttribute('title')).toBe(TOAST_CLOSE_LABEL);
  });
});
