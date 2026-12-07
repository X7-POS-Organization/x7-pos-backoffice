import { describe, expect, it } from 'vitest';
import { customerDetailsPath, parseCustomerId, readCustomerDetailsParam } from './customer-details-link';

describe('customer details deep link', () => {
  it('builds the /customers?customerId= URL', () => {
    expect(customerDetailsPath(42)).toBe('/customers?customerId=42');
  });

  it('reads a valid customer id from the query string', () => {
    expect(readCustomerDetailsParam('?customerId=42')).toBe(42);
    expect(readCustomerDetailsParam('?foo=1&customerId=7')).toBe(7);
    expect(readCustomerDetailsParam('')).toBeNull();
    expect(readCustomerDetailsParam('?customerId=abc')).toBeNull();
    expect(readCustomerDetailsParam('?customerId=-3')).toBeNull();
  });

  it('accepts only positive integer ids', () => {
    expect(parseCustomerId('15')).toBe(15);
    expect(parseCustomerId(15)).toBe(15);
    expect(parseCustomerId(0)).toBeNull();
    expect(parseCustomerId(1.5)).toBeNull();
    expect(parseCustomerId(null)).toBeNull();
    expect(parseCustomerId('')).toBeNull();
  });
});
