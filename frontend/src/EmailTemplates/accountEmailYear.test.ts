import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/configConstants', () => ({
  ticketYear: '2027',
  submissionsForYear: '2026'
}));

import {
  AddressAddedNoticeEmailFn,
  AddressVerificationEmailFn
} from './AddressVerificationEmail';
import { RegistrationEmailFn } from './RegistrationEmail';
import { SignInEmailFn } from './SignInEmail';

// Account emails are not about submissions, so they name the event being
// promoted even while submissionsForYear is still the previous one.
describe('account emails', () => {
  it.each([
    ['sign-in', SignInEmailFn('A B', '123456', 'a@test.email')],
    ['registration', RegistrationEmailFn('A B', '123456', 'a@test.email')],
    ['address check', AddressVerificationEmailFn('a@test.email', '123456')],
    ['address notice', AddressAddedNoticeEmailFn('A B', 'a@test.email')]
  ])('names the promoted event in the %s email', (_name, body) => {
    expect(body).toContain('GLA Summit 2027');
    expect(body).not.toContain('2026');
  });
});
