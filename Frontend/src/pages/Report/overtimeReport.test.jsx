import React from 'react';
import { render, screen, within } from '@testing-library/react';
import OvertimeReport from './overtimeReport';
import axios from 'api/axios';

jest.mock('api/axios', () => ({ get: jest.fn() }));
jest.mock('react-router-dom', () => ({ useNavigate: () => jest.fn() }), { virtual: true });
jest.mock('react-to-print', () => ({ useReactToPrint: () => jest.fn() }));
jest.mock('components/Filter', () => () => null);
jest.mock('components/ui/ColumnSelector', () => ({ ColumnSelector: () => null }));

test('shows the payment column even for users with saved report columns', async () => {
  localStorage.clear();
  localStorage.setItem('visible_cols_overtime', JSON.stringify(['name', 'status']));
  axios.get.mockImplementation(url => {
    if (url === '/overtime-report/monthly') return Promise.resolve({ data: [{ id: 1, employee_id: 1, name: 'Amal', status: 'approved', paymentStatus: 'Paid', ot_hours: 1, amount: 100 }] });
    if (url.startsWith('/company/salary-period/')) return Promise.resolve({ data: { data: null } });
    if (url === '/company-settings') return Promise.resolve({ data: { name: 'Company' } });
    return Promise.resolve({ data: [] });
  });
  render(<OvertimeReport />);
  const table = await screen.findByRole('table');
  expect(within(table).getByText('Payment Status')).toBeInTheDocument();
  expect(await within(table).findByText('Paid')).toBeInTheDocument();
  expect(within(table).getByText('approved')).toBeInTheDocument();
});
