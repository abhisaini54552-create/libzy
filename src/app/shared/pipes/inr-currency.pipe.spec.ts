import { InrCurrencyPipe } from './inr-currency.pipe';

describe('InrCurrencyPipe', () => {
  const pipe = new InrCurrencyPipe();

  it('uses Indian digit grouping', () => {
    expect(pipe.transform(386500)).toBe('₹3,86,500');
  });

  it('renders a dash for missing values', () => {
    expect(pipe.transform(null)).toBe('—');
  });
});
