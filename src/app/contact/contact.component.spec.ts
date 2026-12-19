import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  overrideProvider as override,
} from '../../testing/test-providers';
import { SupportService } from '../core/services/support.service';
import { ToastrHelperService } from '../core/services/toastr-helper.service';
import { UserService } from '../core/services/user.service';
import { ContactComponent } from './contact.component';

const toastr = { info: vi.fn(), error: vi.fn(), handleError: vi.fn() };

async function render(
  support: Record<string, unknown> = {},
  user: { email: string; isAnonymous?: boolean } | null = null,
) {
  await TestBed.configureTestingModule({
    imports: [ContactComponent],
    providers: appTestProviders([
      override(ToastrHelperService, toastr),
      override(SupportService, support),
      override(UserService, { currentUserSig: signal(user) }),
    ]),
  }).compileComponents();
  const fixture = TestBed.createComponent(ContactComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture;
}

function fill(fixture: Awaited<ReturnType<typeof render>>) {
  fixture.componentInstance.form.setValue({
    name: '  Sandy ',
    email: 'sandy@exemple.fr',
    subject: 'Mon compte',
    message: 'Je ne retrouve plus mes médailles.',
  });
}

afterEach(() => {
  vi.clearAllMocks();
  TestBed.resetTestingModule();
});

describe('ContactComponent', () => {
  it('donne son titre a l onglet et le rend en partant', async () => {
    const fixture = await render();
    const title = TestBed.inject(Title);
    expect(title.getTitle()).toBe('Nous écrire | Game Time');
    fixture.destroy();
    expect(title.getTitle()).not.toBe('Nous écrire | Game Time');
  });

  it('preremplit l e-mail d un compte, pas celui d un invite', async () => {
    const member = await render({}, { email: 'a@b.fr', isAnonymous: false });
    expect(member.componentInstance.form.controls.email.value).toBe('a@b.fr');
    TestBed.resetTestingModule();

    const guest = await render({}, { email: '', isAnonymous: true });
    expect(guest.componentInstance.form.controls.email.value).toBe('');
  });

  it('refuse un formulaire incomplet et explique pourquoi', async () => {
    const send = vi.fn(() => of({ id: 'm1' }));
    const fixture = await render({ sendContactMessage: send });
    const page = fixture.componentInstance;
    page.form.controls.email.setValue('pas-un-email');
    page.form.controls.message.setValue('court');

    page.submit();
    fixture.detectChanges();

    expect(send).not.toHaveBeenCalled();
    expect(page.fieldError('name')).toBe('Champ requis');
    expect(page.fieldError('email')).toBe('Adresse e-mail invalide');
    expect(page.fieldError('message')).toBe('Au moins 10 caractères');
    expect(fixture.nativeElement.textContent).toContain('Champ requis');
  });

  it('envoie le message nettoye puis remercie', async () => {
    const send = vi.fn(() => of({ id: 'm1' }));
    const fixture = await render({ sendContactMessage: send });
    const page = fixture.componentInstance;
    fill(fixture);

    page.submit();
    fixture.detectChanges();

    expect(send).toHaveBeenCalledWith({
      name: 'Sandy',
      email: 'sandy@exemple.fr',
      subject: 'Mon compte',
      message: 'Je ne retrouve plus mes médailles.',
    });
    expect(page.sent()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Message envoyé');

    page.writeAgain();
    expect(page.sent()).toBe(false);
    expect(page.form.controls.subject.value).toBe('');
    expect(page.form.controls.email.value).toBe('sandy@exemple.fr');
  });

  it('garde le message et previent en cas d echec', async () => {
    const fixture = await render({
      sendContactMessage: () => throwError(() => new Error('refus')),
    });
    const page = fixture.componentInstance;
    fill(fixture);

    page.submit();

    expect(page.sent()).toBe(false);
    expect(page.sending()).toBe(false);
    expect(page.form.controls.subject.value).toBe('Mon compte');
    expect(toastr.handleError).toHaveBeenCalledWith(expect.any(Error), true);
  });
});
