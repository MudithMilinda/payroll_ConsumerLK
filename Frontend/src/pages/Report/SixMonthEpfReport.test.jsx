import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import SixMonthEpfReport from './SixMonthEpfReport';
import axios from 'api/axios';
import XLSX from 'xlsx-js-style';

jest.mock('api/axios', () => ({ get: jest.fn() }));
jest.mock('react-router-dom', () => ({ useNavigate: () => jest.fn() }), { virtual: true });
jest.mock('react-to-print', () => ({ useReactToPrint: () => jest.fn() }));
jest.mock('xlsx-js-style', () => ({ utils: { aoa_to_sheet: jest.fn(), encode_cell: jest.fn(), book_new: jest.fn(), book_append_sheet: jest.fn() }, writeFile: jest.fn() }));

test('C Report accepts a custom range ending in the current month and exports all columns', async () => {
  XLSX.utils.aoa_to_sheet.mockReturnValue({});
  XLSX.utils.encode_cell.mockReturnValue('A1');
  XLSX.utils.book_new.mockReturnValue({});
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
  const year = Number(parts.find(part => part.type === 'year').value);
  const month = Number(parts.find(part => part.type === 'month').value);
  const currentIndex = year * 12 + month - 1;
  const key = index => `${Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`;
  const current = key(currentIndex);
  const start = key(currentIndex - 7);
  axios.get.mockImplementation((url, config) => {
    if (url === '/epf/c-report') {
      const [startYear, startMonth] = config.params.from_month.split('-').map(Number);
      const first = startYear * 12 + startMonth - 1;
      const records = Array.from({ length: currentIndex - first + 1 }, (_, offset) => ({ employee_internal_id: 1, employee_id: 'E1', first_name: 'John', last_name: 'Perera', epf_no: '05', nic: '123V', year: Math.floor((first + offset) / 12), month: (first + offset) % 12 + 1, contribution_base: 1000, epf_employee: 80, epf_employer: 120 }));
      return Promise.resolve({ data: { records } });
    }
    if (url === '/company-settings') return Promise.resolve({ data: { name: 'Example' } });
    return Promise.resolve({ data: [] });
  });
  render(<SixMonthEpfReport />);
  expect(screen.getByLabelText('To Month')).toHaveValue(current);
  expect(screen.getByLabelText('To Month')).toHaveAttribute('readonly');
  fireEvent.change(screen.getByLabelText('From Month'), { target: { value: key(currentIndex + 1) } });
  fireEvent.click(screen.getByRole('button', { name: 'View report' }));
  expect(screen.getByRole('alert')).toHaveTextContent('no later than the current month');
  expect(axios.get).not.toHaveBeenCalledWith('/epf/c-report', expect.anything());
  fireEvent.change(screen.getByLabelText('From Month'), { target: { value: start } });
  fireEvent.click(screen.getByRole('button', { name: 'View report' }));
  const table = await screen.findByRole('table');
  expect(within(table).getByText('Perera J')).toBeInTheDocument();
  expect(within(table).getAllByText('1,600.00')).toHaveLength(2);
  expect(axios.get).toHaveBeenCalledWith('/epf/c-report', expect.objectContaining({ params: expect.objectContaining({ from_month: start, to_month: current }) }));
  fireEvent.click(screen.getByRole('button', { name: /Export Excel/ }));
  expect(XLSX.utils.aoa_to_sheet).toHaveBeenCalledWith(expect.arrayContaining([expect.arrayContaining(['Perera J', '05', '123V', 1600])]));
  expect(XLSX.utils.book_append_sheet).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ '!cols': expect.arrayContaining([expect.anything()]) }), 'C Report');
  expect(XLSX.utils.book_append_sheet.mock.calls[0][1]['!cols']).toHaveLength(21);
  expect(XLSX.utils.book_append_sheet).toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('From Month'), { target: { value: key(currentIndex - 1) } });
  await waitFor(() => expect(screen.queryByRole('table')).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'View report' }));
  await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/epf/c-report', expect.objectContaining({ params: expect.objectContaining({ from_month: key(currentIndex - 1), to_month: current }) })));
  fireEvent.change(screen.getByLabelText('From Month'), { target: { value: current } });
  fireEvent.click(screen.getByRole('button', { name: 'View report' }));
  await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/epf/c-report', expect.objectContaining({ params: expect.objectContaining({ from_month: current, to_month: current }) })));
});
