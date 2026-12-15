import { buildSixMonthEpfData, epfTotalContribution } from './sixMonthEpfData';

const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];
const total = row => row.epf_employee == null || row.epf_employer == null ? null : Number(row.epf_employee) + Number(row.epf_employer);

test('summarises six months and keeps missing amounts distinct from zero', () => {
  const records = months.map((month, index) => ({ employee_internal_id: 1, year: 2026, month: index + 1, contribution_base: 1000, epf_employee: 80, epf_employer: 120 }));
  const result = buildSixMonthEpfData(records, months, total);
  expect(result.rows[0].total).toBe(1200);
  expect(result.totals['2026-01']).toEqual({ earnings: 1000, contribution: 200 });
  records[2].contribution_base = null;
  records[3].epf_employer = null;
  const partial = buildSixMonthEpfData(records, months, total);
  expect(partial.totals['2026-03'].earnings).toBeNull();
  expect(partial.rows[0].total).toBeNull();
  expect(partial.totals['2026-04'].contribution).toBeNull();
});

test('rejects duplicate employee/month records', () => {
  const row = { employee_internal_id: 1, year: 2026, month: 1 };
  expect(() => buildSixMonthEpfData([row, row], months, total)).toThrow(/Duplicate/);
});

test('EPF contribution uses both recorded shares without inventing a missing value', () => {
  expect(epfTotalContribution({ epf_employee: '80.00', epf_employer: '120.00' })).toBe(200);
  expect(epfTotalContribution({ epf_employee: 0, epf_employer: 0 })).toBe(0);
  expect(epfTotalContribution({ epf_employee: '0.10', epf_employer: '0.20' })).toBe(0.3);
  expect(epfTotalContribution({ epf_employee: null, epf_employer: 120 })).toBeNull();
});
