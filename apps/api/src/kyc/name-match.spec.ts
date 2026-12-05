import { describe, expect, it } from 'vitest';
import { maskId, namesMatch } from './name-match.js';

describe('namesMatch', () => {
  const record = {
    firstName: 'ADAEZE',
    middleName: 'Chioma',
    lastName: 'Obi-Okafor',
  };

  it('matches regardless of case, order, hyphens and middle names', () => {
    expect(namesMatch(record, { firstName: 'adaeze', lastName: 'Okafor' })).toBe(true);
    expect(namesMatch(record, { firstName: 'Chioma', lastName: 'Obi' })).toBe(true);
  });

  it('ignores accents', () => {
    expect(namesMatch({ firstName: 'Jose', lastName: 'Ade' }, { firstName: 'José', lastName: 'Adé' })).toBe(true);
  });

  it('rejects a name that is not on the record', () => {
    expect(namesMatch(record, { firstName: 'Ada', lastName: 'Obi' })).toBe(false);
    expect(namesMatch(record, { firstName: '', lastName: '' })).toBe(false);
  });

  it('masks all but the first and last three digits', () => {
    expect(maskId('22222222222')).toBe('222*****222');
  });
});
