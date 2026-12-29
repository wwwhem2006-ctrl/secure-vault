import { describe, expect, it } from 'vitest';
import { formatBytes, getErrorMessage } from '../utils/format';

describe('Frontend formatting utilities', () => {
  it('formats bytes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1048576)).toBe('1 MB');
  });

  it('extracts error messages safely', () => {
    expect(getErrorMessage({ response: { data: { error: 'Access denied' } } })).toBe('Access denied');
    expect(getErrorMessage(null, 'Fallback')).toBe('Fallback');
  });
});
