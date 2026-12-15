import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import SalarySheet from './SalarySheet';
import axios from 'api/axios';
import XLSX from 'xlsx-js-style';

jest.mock('api/axios', () => ({ get: jest.fn() }));
jest.mock('react-router-dom', () => ({ useNavigate: () => jest.fn() }), { virtual: true });
jest.mock('react-to-print', () => ({ useReactToPrint: () => jest.fn() }));
jest.mock('components/ReportFilter', () => () => null);
jest.mock('components/ui/ColumnSelector', () => ({ ColumnSelector: () => null }));
jest.mock('xlsx-js-style', () => ({ utils: { book_new: jest.fn(() => ({})), aoa_to_sheet: jest.fn(() => ({ '!ref': 'A1:A6' })), sheet_add_json: jest.fn(), decode_range: jest.fn(() => ({ s: { c: 0 }, e: { c: 0 } })), encode_cell: jest.fn(() => 'A6'), book_append_sheet: jest.fn() }, writeFile: jest.fn() }));

test('salary payment status appears on screen and in the Excel export', async () => {
  XLSX.utils.book_new.mockReturnValue({});
  XLSX.utils.aoa_to_sheet.mockReturnValue({ '!ref': 'A1:A6' });
  XLSX.utils.decode_range.mockReturnValue({ s: { c: 0 }, e: { c: 0 } });
  XLSX.utils.encode_cell.mockReturnValue('A6');
  localStorage.clear();
  localStorage.setItem('visible_cols_salary_sheet', JSON.stringify(['name', 'basic']));
  axios.get.mockImplementation(url => url === '/paysheet'
    ? Promise.resolve({ data: { employees: [
      { id: 1, employeeCode: 'E1', name: 'Amal', basicSalary: 1000, status: 'Paid' },
      { id: 2, employeeCode: 'E2', name: 'Nimal', basicSalary: 1000, status: 'Pending' },
    ], companySettings: {} } })
    : Promise.resolve({ data: [] }));
  render(<SalarySheet />);
  const table = await screen.findByRole('table');
  expect(await within(table).findByText('Amal')).toBeInTheDocument();
  expect(within(table).getByText('Payment Status')).toBeInTheDocument();
  expect(within(table).getByText('Paid')).toHaveClass('text-green-700');
  expect(within(table).getByText('Unpaid')).toHaveClass('text-red-700');
  fireEvent.click(screen.getByRole('button', { name: 'Export Excel' }));
  expect(XLSX.utils.sheet_add_json).toHaveBeenCalledWith(expect.anything(), expect.arrayContaining([
    expect.objectContaining({ 'Payment Status': 'Paid' }),
    expect.objectContaining({ 'Payment Status': 'Unpaid' }),
  ]), expect.objectContaining({ origin: 'A6' }));
});
