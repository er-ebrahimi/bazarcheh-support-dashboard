import { businessMinutesLeft } from './businessTime';

function at(iso: string): number {
  return Date.parse(iso);
}

describe('businessMinutesLeft', () => {
  it('does not count Thursday night until Saturday 09:00 Tehran', () => {
    const received = '2026-08-20T12:30:00Z'; // Thu 16:00 Tehran
    expect(businessMinutesLeft(received, at('2026-08-22T05:30:00Z'))).toBe(120);
    expect(businessMinutesLeft(received, at('2026-08-22T07:30:00Z'))).toBe(0);
    expect(businessMinutesLeft(received, at('2026-08-22T08:00:00Z'))).toBe(-30);
  });

  it('stalls across the Nowruz holiday cluster', () => {
    const received = '2026-03-19T12:30:00Z'; // Thu 16:00 Tehran
    // Tue 2026-03-24 09:00 Tehran is holiday 1405/01/04
    expect(businessMinutesLeft(received, at('2026-03-24T05:30:00Z'))).toBe(120);
    // Wed 2026-03-25 09:00 Tehran is the first open moment
    expect(businessMinutesLeft(received, at('2026-03-25T05:30:00Z'))).toBe(120);
    expect(businessMinutesLeft(received, at('2026-03-25T06:30:00Z'))).toBe(60);
  });

  it('counts only 09:00-17:00 across the night and closed days', () => {
    const received = '2026-08-22T12:30:00Z'; // Sat 16:00 Tehran
    // Sun 2026-08-23 is a holiday; Mon 09:30 Tehran counts 30 min
    expect(businessMinutesLeft(received, at('2026-08-24T06:00:00Z'))).toBe(30);
  });

  it('counts nothing on Thursday or Friday', () => {
    const received = '2026-08-19T12:30:00Z'; // Wed 16:00 Tehran
    expect(businessMinutesLeft(received, at('2026-08-20T06:30:00Z'))).toBe(60);
  });

  it('is negative once overdue', () => {
    const received = '2026-08-17T05:30:00Z'; // Mon 09:00 Tehran
    expect(businessMinutesLeft(received, at('2026-08-22T08:00:00Z'))).toBe(-1470);
  });

  it('returns an integer truncated toward zero', () => {
    const received = '2026-08-22T06:00:30Z'; // half minute past 09:30
    expect(businessMinutesLeft(received, at('2026-08-22T08:00:00Z'))).toBe(0);
  });
});
