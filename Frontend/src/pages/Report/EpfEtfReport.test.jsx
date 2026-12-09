import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import EpfEtfReport from './EpfEtfReport';
import axios from 'api/axios';
import XLSX from 'xlsx-js-style';

jest.mock('api/axios', () => ({ get: jest.fn() }));
jest.mock('react-router-dom', () => ({ useNavigate: () => jest.fn() }), { virtual: true });
jest.mock('react-to-print', () => ({ useReactToPrint: () => jest.fn() }));
jest.mock('components/ReportFilter', () => () => null);
jest.mock('hooks/usePermissions', () => () => ({ permissions: [] }));
jest.mock('xlsx-js-style', () => ({ utils: { book_new: jest.fn(), aoa_to_sheet: jest.fn(), sheet_add_json: jest.fn(), decode_range: jest.fn(), encode_cell: jest.fn(), book_append_sheet: jest.fn() }, writeFile: jest.fn() }));

test('EPF template displays and exports contribution amounts and recorded earnings', async () => {
  localStorage.setItem('userRole', 'superadmin');
  XLSX.utils.book_new.mockReturnValue({});
  XLSX.utils.aoa_to_sheet.mockReturnValue({ '!ref': 'A1:H9' });
  XLSX.utils.decode_range.mockReturnValue({ s: { c: 0 }, e: { c: 7, r: 8 } });
  XLSX.utils.encode_cell.mockReturnValue('A7');
  axios.get.mockImplementation(url => {
    if (url === '/company/salary-period-current') return Promise.resolve({ data: { data: { period_start: '2026-12-01', period_end: '2026-12-31' } } });
    if (url === '/company-settings') return Promise.resolve({ data: { name: 'Example', salary_start_day: 1, salary_end_day: 31 } });
    if (url === '/epf/monthly') return Promise.resolve({ data: [
      { employee_id: 'E1', epf_no: '05', first_name: 'John', last_name: 'Perera', nic: '123V', contributionBase: 50000, employeeEPF: 4000, employerEPF: 6000, totalContribution: 10000 },
      { employee_id: 'E2', epf_no: '06', first_name: 'Anne', last_name: 'Silva', nic: '456V', contributionBase: null, employeeEPF: 2000, employerEPF: 3000, totalContribution: 5000 },
    ] });
    return Promise.resolve({ data: [] });
  });
  render(<EpfEtfReport />);
  fireEvent.click(screen.getByRole('button', { name: 'EPF Report' }));
  const table = await screen.findByRole('table');
  expect(await within(table).findByText('Perera J')).toBeInTheDocument();
  expect(within(table).getByText("Employee's Name")).toBeInTheDocument();
  expect(within(table).getByText('National ID No')).toBeInTheDocument();
  expect(within(table).getByText('Member No')).toBeInTheDocument();
  expect(within(table).getByText('Contribution')).toBeInTheDocument();
  expect(within(table).getByText('50,000.00')).toBeInTheDocument();
  expect(screen.getByText(/Earnings unavailable/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Cheque number'), { target: { value: '12345' } });
  fireEvent.click(screen.getByRole('button', { name: 'Export Excel' }));
  expect(XLSX.utils.sheet_add_json).toHaveBeenCalledWith(expect.anything(), expect.arrayContaining([
    expect.objectContaining({ "Employee's Name": 'Perera J', 'National ID No': '123V', 'Member No': '05', 'Contribution Total': 10000, Employer: 6000, Employee: 4000, 'Total Earnings (Rs)': 50000 }),
    expect.objectContaining({ 'Total Earnings (Rs)': '—' }),
  ]), expect.objectContaining({ origin: 'A7' }));
  expect(XLSX.utils.aoa_to_sheet).toHaveBeenCalledWith(expect.arrayContaining([expect.arrayContaining([expect.objectContaining({ v: expect.stringContaining('12345') })])]));
});
