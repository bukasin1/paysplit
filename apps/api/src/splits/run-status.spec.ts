import { describe, expect, it } from 'vitest';
import { runStatus } from './run-status.js';

describe('runStatus', () => {
  it('is pending while any transfer is in flight', () => {
    expect(runStatus(['completed', 'pending', 'failed'])).toBe('pending');
  });

  it('is successful when every rule was paid, or there were none', () => {
    expect(runStatus(['completed', 'completed'])).toBe('successful');
    expect(runStatus([])).toBe('successful');
  });

  it('is partially completed when some rules were paid', () => {
    expect(runStatus(['completed', 'skipped'])).toBe('partially_completed');
    expect(runStatus(['completed', 'failed'])).toBe('partially_completed');
  });

  it('is failed when nothing was paid', () => {
    expect(runStatus(['failed', 'skipped'])).toBe('failed');
  });
});
