import { calculateMeasurementTotals, newCategory, quotationHtml } from '@/features/sites/estimate';
import { GSTIN_RE, amountInWords, businessHeaderHtml, extrasColumns, extrasToUpload, hasExtrasColumns, mergeBusiness, missingDetails, paymentDetailsHtml } from './business';

describe('business details', () => {
  it('prefers database fields, keeps phone-only extras, and falls back to the login email', () => {
    const b = mergeBusiness(
      { business_name: 'Sri Maha Painting Service', full_name: 'Kamesh S', phone_number: '9876543210', gstin: '33abcde1234f1z5', tagline: 'Quality finish' },
      { name: 'Old name', address: '12 Anna Nagar, Chennai' },
      { upi: 'srimaha@okaxis', bank: { holder: 'Sri Maha', bank: 'SBI', account: '1234', ifsc: 'SBIN0001234', branch: '' } },
      'owner@example.com', 'You',
    );
    expect(b.name).toBe('Sri Maha Painting Service');
    expect(b.address).toBe('12 Anna Nagar, Chennai');
    expect(b.gstin).toBe('33ABCDE1234F1Z5');
    expect(GSTIN_RE.test(b.gstin)).toBe(true);
    expect(b.email).toBe('owner@example.com');
    expect(b.sac).toBe('995473');
    expect(missingDetails(b)).toEqual([]);
    expect(missingDetails({ ...b, gstin: '', upi: '', bank: { ...b.bank, account: '' } })).toEqual(['GSTIN', 'bank or UPI']);
  });

  it('prints name, mobile, email and GSTIN in the PDF header, escaped', () => {
    const b = mergeBusiness({ business_name: 'A & B Paints', phone_number: '98765', gstin: '33ABCDE1234F1Z5', pan_number: 'abcde1234f' }, null, {}, 'a@b.in', '');
    const h = businessHeaderHtml(b, { title: 'Quotation', lines: [['No.', 'Q-1']] });
    expect(h).toContain('A &amp; B Paints');
    expect(h).toContain('<b>Mobile</b> 98765');
    expect(h).toContain('<b>Email</b> a@b.in');
    expect(h).toContain('<b>GSTIN</b> 33ABCDE1234F1Z5');
    expect(h).toContain('<b>PAN</b> ABCDE1234F');
    expect(paymentDetailsHtml(b)).toBe('');
  });

  it('writes amounts in Indian words', () => {
    expect(amountInWords(227140)).toBe('Rupees Two Lakh Twenty Seven Thousand One Hundred Forty Only');
    expect(amountInWords(12500000)).toBe('Rupees One Crore Twenty Five Lakh Only');
    expect(amountInWords(805)).toBe('Rupees Eight Hundred Five Only');
    expect(amountInWords(0)).toBe('Rupees Zero Only');
  });
});


describe('quotation PDF', () => {
  it('has the provider details, GST split, amount in words, bank, terms and validity', () => {
    const cat = { ...newCategory('Interior painting', 'c1'), specification: 'Putty, primer, 2 coats', rate_per_sqft: 20, summary_area_sqft: 1200 };
    const e = calculateMeasurementTotals({ categories: [cat], discount_amount: 1000, tax_percent: 18 });
    const biz = mergeBusiness(
      { business_name: 'Sri Maha Painting Service', full_name: 'Kamesh S', phone_number: '9876543210', gstin: '33ABCDE1234F1Z5', pan_number: 'ABCDE1234F' },
      null, { upi: 'srimaha@okaxis', validityDays: 15 }, 'owner@example.com', '',
    );
    const html = quotationHtml({ client_name: 'Mr Kumar', site_name: '3BHK, Anna Nagar', phone: '9000000000' }, e, biz, 'Q-261215-01', new Date(2026, 11, 15));
    for (const part of ['Sri Maha Painting Service', '<b>Mobile</b> 9876543210', '<b>Email</b> owner@example.com', '<b>GSTIN</b> 33ABCDE1234F1Z5',
      'Q-261215-01', '15 Dec 2026', '30 Dec 2026', 'Mr Kumar', '995473', 'CGST 9%', 'SGST 9%', '₹27,140',
      'Rupees Twenty Seven Thousand One Hundred Forty Only', 'srimaha@okaxis', 'Advance of 40%', 'Authorised signatory']) {
      expect(html).toContain(part);
    }
  });
});

describe('business details in the database', () => {
  const db = {
    business_name: 'Sri Maha', business_email: 'office@srimaha.in', alt_phone_number: '98400 00002', website: 'srimaha.in', state: 'Tamil Nadu',
    bank_account_holder: 'Sri Maha Painting', bank_name: 'SBI', bank_branch: 'Palladam', bank_account_number: '123456789', bank_ifsc: 'sbin0001234',
    upi_id: 'srimaha@sbi', sac_code: '995473', quote_validity_days: 15, quote_terms: 'Term A\nTerm B',
  };
  it('reads them from the profile before the phone copy', () => {
    const b = mergeBusiness(db, null, { email: 'old@x.in', upi: 'old@upi', validityDays: 45 }, 'login@x.in', '');
    expect(b).toMatchObject({ email: 'office@srimaha.in', altPhone: '98400 00002', website: 'srimaha.in', state: 'Tamil Nadu', upi: 'srimaha@sbi', validityDays: 15, terms: 'Term A\nTerm B' });
    expect(b.bank).toEqual({ holder: 'Sri Maha Painting', bank: 'SBI', branch: 'Palladam', account: '123456789', ifsc: 'SBIN0001234' });
  });
  it('falls back to the phone copy, then defaults', () => {
    const b = mergeBusiness({ business_name: 'X' }, null, { upi: 'x@upi', bank: { holder: 'X', bank: '', account: '1', ifsc: '', branch: '' } }, 'login@x.in', '');
    expect(b).toMatchObject({ upi: 'x@upi', email: 'login@x.in', sac: '995473', validityDays: 30 });
    expect(b.bank.account).toBe('1');
  });
  it('round-trips through the columns', () => {
    const b = mergeBusiness(db, null, {}, '', '');
    expect(mergeBusiness({ business_name: 'Sri Maha', ...extrasColumns(b) }, null, {}, '', '')).toEqual(b);
  });
  it('copies up only phone values the database lacks, not defaults', () => {
    expect(extrasToUpload({ upi_id: 'db@upi', quote_terms: null }, { upi: 'phone@upi', website: 'w.in', sac: '995473', validityDays: 30 })).toEqual({ website: 'w.in' });
    expect(extrasToUpload(db, { upi: 'phone@upi' })).toBeNull();
    expect(hasExtrasColumns({ quote_terms: null })).toBe(true);
    expect(hasExtrasColumns({ business_name: 'x' })).toBe(false);
  });
});
