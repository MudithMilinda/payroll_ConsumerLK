import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import OvertimePayments from './OvertimePayments';
import axios from 'api/axios';
let mockCanMarkPaid = true;

jest.mock('api/axios', () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock('hooks/usePermissions', () => () => ({ canReject: (module) => mockCanMarkPaid && module === 'overtime_payments' }));
jest.mock('react-toastify', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

test('selects unpaid employees and records them together', async () => {
  axios.get.mockResolvedValue({ data: { records: [
    { id: 1, employee_id: 10, employee_name: 'Amal', employee_code: 'E10', ot_hours: 2, amount: 500, payment_status: 'unpaid' },
    { id: 2, employee_id: 11, employee_name: 'Nimal', employee_code: 'E11', ot_hours: 1, amount: 250, payment_status: 'unpaid' },
    { id: 3, employee_id: 12, employee_name: 'Kamal', employee_code: 'E12', ot_hours: 1, amount: 200, payment_status: 'in_payslip' },
  ] } });
  axios.post.mockResolvedValue({ data: {} });
  render(<OvertimePayments />);
  await screen.findByText('Amal');
  expect(screen.getAllByRole('button', { name: 'Mark as paid' })).toHaveLength(3);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Select all unpaid employees' }));
  fireEvent.click(screen.getByRole('button', { name: 'Mark selected as paid (3)' }));
  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).getByText(/3 employees/)).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Confirm payment' })).toBeDisabled();
  fireEvent.click(within(dialog).getByRole('checkbox'));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm payment' }));
  await waitFor(() => expect(axios.post).toHaveBeenCalledWith('/overtime-payments', expect.objectContaining({ payments: [
    expect.objectContaining({ employeeId: 10, recordIds: [1], expectedAmount: 500 }),
    expect.objectContaining({ employeeId: 11, recordIds: [2], expectedAmount: 250 }),
    expect.objectContaining({ employeeId: 12, recordIds: [3], expectedAmount: 200 }),
  ], acknowledgeIncludedInPayslip: true })));
});

test('view icon opens an OT payslip with the recorded paid amounts', async () => {
  axios.get.mockImplementation(url => url === '/company-settings'
    ? Promise.resolve({ data: { name: 'Example Company' } })
    : Promise.resolve({ data: { records: [{ id: 4, employee_id: 15, employee_name: 'Saman', employee_code: 'E15', department: 'Sales', ot_date: '2026-12-02', overtime_type: 'Normal', ot_hours: 9, amount: 900, paid_hours: 2, paid_amount: 250, payment_status: 'paid', payment_date: '2026-12-20', payment_method: 'Cash', reference_no: 'REF-1' }] } }));
  render(<OvertimePayments />);
  expect(await screen.findByRole('button', { name: 'Print OT payment slip for Saman' })).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'View OT payslip for Saman' }));
  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).getByRole('button', { name: 'Print slip' })).toBeInTheDocument();
  expect(within(dialog).getByText('OT Payslip')).toBeInTheDocument();
  expect(within(dialog).getByText('Example Company')).toBeInTheDocument();
  expect(within(dialog).getByText('2026-12-02')).toBeInTheDocument();
  expect(within(dialog).getAllByText('250.00')).toHaveLength(2);
  expect(within(dialog).queryByText('900.00')).not.toBeInTheDocument();
  expect(within(dialog).getByText('Reference: REF-1')).toBeInTheDocument();
});

test('a user without approval permission cannot mark payments paid', async () => {
  mockCanMarkPaid = false;
  axios.get.mockResolvedValue({ data: { records: [{ id: 1, employee_id: 10, employee_name: 'Amal', employee_code: 'E10', ot_hours: 2, amount: 500, payment_status: 'unpaid' }] } });
  render(<OvertimePayments />);
  await screen.findByText('Amal');
  expect(screen.getByRole('button', { name: 'Mark as paid' })).toBeDisabled();
  expect(screen.getByText(/requires OT Payments Approve \/ Reject permission/)).toBeInTheDocument();
  mockCanMarkPaid = true;
});
