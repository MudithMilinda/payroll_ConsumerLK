import React from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import Layout from "./Layout";
import Dashboard from "pages/Dashboard";
import Login from "pages/login/login";
import CreateEmployee from "pages/employee/create-employee";
import Employee from "pages/employee/EmployeePages";
import Systemsetting from "pages/Systemsetting";
import SuperadminSettings from "pages/SuperadminSettings";
import PaysheetDesign from "pages/PaysheetDesign";
import OvertimePayments from "pages/Salary/OvertimePayments";
import CustomFields from "pages/CustomFields";
import Branch from "pages/branch/Branch";
import Department from "pages/department/Department";
import Shift from "pages/shift/Shift";
import Designation from "pages/designation/Designation";
import EmployeeType from "pages/employee-type/EmployeeType";
import PayrollSetupHub from "pages/PayrollSetupHub";
import PaymentMethod from "pages/payment-method/paymentMethod";
import AdvanceOption from "pages/advance-option/advanceOption";
import DeductionOption from "pages/deduction-option/deductionOption";
import LoanOption from "pages/loan-option/loanOption";
// import OvertimeSetting from 'pages/overtime/overtimesetting';
import CompanyBrandingLoader from "components/CompanyBrandingLoader";
import PrivateRoute from "routes/PrivateRoute";
import PublicRoute from "routes/PublicRoute";
import PermissionRoute from "routes/PermissionRoute";
import RoleRoute from "routes/RoleRoute";
import ViewEmployee from "pages/employee/view_employee";
import User from "pages/user/User";
import EditUser from "pages/user/edit-user";
import CreateUser from "pages/user/create-user";
import PermissionManagement from "pages/user/permission";
import UserPagePermission from "pages/user/UserPagePermission";
import { AttendanceDashboard } from "pages/Attendance/Attendance";
import LeaveType from "pages/Leave-types/LeaveType";
import Leave from "pages/leave/Leave";
import CreateLeave from "pages/leave/create-leave";
import EditLeave from "pages/leave/edit-leave";
import Basicsalary from "pages/Payroll/basicsalary";
import Overtime from "pages/Payroll/overtime";
import EPFandETF from "pages/Payroll/EPF&ETF";
import Allowances from "pages/allowance-option/alllowanceRule";
import LateAbsent from "pages/Payroll/lateabsent";
import EarlyOut from "pages/Payroll/earlyout";
import EarlyIn from "pages/Payroll/EarlyIn";
import SalarySheet from "pages/Report/SalarySheet";
import UserProfile from "pages/user/user-profile";
import CreateLoan from "pages/Payroll/loan/create-loan";
import Loan from "pages/Payroll/loan/loan";

import OvertimeSettings from "pages/overtime/overtimetype";
import Deduction from "pages/Payroll/deduction";
import Commission from "pages/Payroll/commision";
import AdvancePayment from "pages/Payroll/advancePayment";
import Salary from "pages/Salary/salary";
import LateDeduction from "pages/LateDeduction/latededuction";
import EarlyOutDeduction from "pages/EarlyOutDeduction/earlyoutdeduction";
import EarlyInAllowance from "pages/EarlyInAllowance/EarlyinAllowance";
import OvertimeReport from "pages/Report/overtimeReport";
import Reports from "pages/Report/reportsview";
import EPFReport from "pages/Report/EpfEtfReport";
import SixMonthEpfReport from "pages/Report/SixMonthEpfReport";
import EtfReport from "pages/Report/EpfEtfReport";
import LoanReport from "pages/Report/loanReport";
import EmployeeDetailReport from "pages/Report/employeedetail";
import LoanInstallmentsReport from "pages/Report/loanInstallmentsReport";
import MonthlyLoanInstallmentReport from "pages/Report/MonthlyLoanInstallmentReport";
import LeaveReport from "pages/Report/leaveReport";
import ShiftAssignment from "pages/employee-Schedule/EmployeeSchedules";
import CashWithdrawalReport from "pages/Report/CashWithdrawalReport";
import HolidayType from "pages/Holiday-types/holiday_types";
import AttendanceReport from "pages/Report/AttendanceReport";
import AssetInventory from "pages/employee/AssetInventory";
import EmployeeSchedulesReport from "pages/Report/employeeSchedulesReport";
import AllowanceReport from "pages/Report/AllowanceReport";
import BasicSalaryReport from "pages/Report/BasicSalaryReport";
import HourlyPayReport from "pages/Report/HourlyPayReport";
import DeductionReport from "pages/Report/DeductionReport";
import CommissionReport from "pages/Report/CommissionReport";
import AdvanceReport from "pages/Report/AdvanceReport";
import FingerprintReport from "pages/Report/FingerprintReport";
import AttendanceExceptionReport from "pages/Report/AttendanceExceptionReport";
import AssetReport from "pages/Report/AssetReport";
import EmployeePromotionReport from "pages/Report/Employeepromotion";
import CommissionType from "pages/commision-type/commisiontype";
import EmployeePromotionPage from "pages/employee/Employeepromotion";
import IncentiveTypesSetup from "pages/Incentive-types/IncentiveTypesSetup";
import ActivityLogs from "pages/ActivityLogs";
import Employee360 from "pages/employee/Employee360";

import ManualBackup from "pages/ManualBackup";

import LicenseGate from "components/LicenseGate";
import PayrollSystemSetup from "pages/PayrollSetup/PayrollSystemSetup";
import SalaryCycles from "pages/PayrollSetup/SalaryCycles";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "./toast.css";


function App() {
  return (
    <>
      <CompanyBrandingLoader />
      <ToastContainer position="top-right" autoClose={3000} />
      <LicenseGate>
        <Router>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicRoute>
                <Login />
              </PublicRoute>
            }
          />
          <Route
            path="/"
            element={
              <PrivateRoute>
                <Layout />
              </PrivateRoute>
            }
          >
            <Route
              path="/Report/hourlyPayReport"
              element={<PermissionRoute requiredPermissions={["reports_basicsalary.view"]}><HourlyPayReport /></PermissionRoute>}
            />
            <Route
              path="/cash-withdrawal-report"
              element={
                <PermissionRoute
                  requiredPermissions={["reports_cash_withdrawal.view"]}
                >
                  <CashWithdrawalReport />
                </PermissionRoute>
              }
            />
            <Route
              index
              element={
                <PermissionRoute requiredPermissions={["dashboard.view"]}>
                  <Dashboard />
                </PermissionRoute>
              }
            />
            <Route
              path="/employee/create"
              element={
                <PermissionRoute requiredPermissions={["employee.create"]}>
                  <CreateEmployee />
                </PermissionRoute>
              }
            />
            <Route
              path="/employee/management"
              element={
                <PermissionRoute requiredPermissions={["employee.view"]}>
                  <Employee />
                </PermissionRoute>
              }
            />
            <Route
              path="/employee/360/:id?"
              element={
                <PermissionRoute requiredPermissions={["employee_360.view"]}>
                  <Employee360 />
                </PermissionRoute>
              }
            />
            <Route
              path="/employee/promotion"
              element={
                <PermissionRoute
                  requiredPermissions={["employee_promotion.view"]}
                >
                  <EmployeePromotionPage />
                </PermissionRoute>
              }
            />
            <Route
              path="/employee/view"
              element={
                <PermissionRoute requiredPermissions={["employee.view"]}>
                  <ViewEmployee />
                </PermissionRoute>
              }
            />
            <Route
              path="/inventory/assets"
              element={
                <PermissionRoute
                  anyPermissions={[
                    "inventory.manage",
                    "inventory.view",
                    "inventory_categories.manage",
                    "inventory_categories.view",
                    "inventory_assignments.manage",
                    "inventory_assignments.view",
                  ]}
                >
                  <AssetInventory />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup"
              element={
                <PermissionRoute
                  anyPermissions={[
                    "branch.view",
                    "department.view",
                    "designation.view",
                    "employee_type.view",
                    "shift.view",
                    "holiday_type.view",
                    "deduction_option.view",
                    "loan_option.view",
                    "commission_type.view",
                    "incentive_types.view",
                    "advance_option.view",
                    "payment_method.view",
                    "leave_type.view",
                    "overtime_setting.view",
                    "late_deduction.view",
                    "early_out_deduction.view",
                    "early_in_allowance.view",
                    "allowance_rule.view",
                    "custom_fields.view",
                  ]}
                >
                  <PayrollSetupHub />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/branch"
              element={
                <PermissionRoute requiredPermissions={["branch.view"]}>
                  <Branch />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/salary-cycles"
              element={<PermissionRoute requiredPermissions={["system_setting.view"]}><SalaryCycles /></PermissionRoute>}
            />
            <Route
              path="/payrollsetup/shift"
              element={
                <PermissionRoute requiredPermissions={["shift.view"]}>
                  <Shift />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/shift/employee-schedule"
              element={
                <PermissionRoute requiredPermissions={["employee_schedule.view"]}>
                  <ShiftAssignment />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/department"
              element={
                <PermissionRoute requiredPermissions={["department.view"]}>
                  <Department />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/designation"
              element={
                <PermissionRoute requiredPermissions={["designation.view"]}>
                  <Designation />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/employee-type"
              element={
                <PermissionRoute requiredPermissions={["employee_type.view"]}>
                  <EmployeeType />
                </PermissionRoute>
              }
            />

            <Route
              path="/payrollsetup/payment-method"
              element={
                <PermissionRoute requiredPermissions={["payment_method.view"]}>
                  <PaymentMethod />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/deduction-option"
              element={
                <PermissionRoute
                  requiredPermissions={["deduction_option.view"]}
                >
                  <DeductionOption />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/advance-option"
              element={
                <PermissionRoute requiredPermissions={["advance_option.view"]}>
                  <AdvanceOption />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/loan-option"
              element={
                <PermissionRoute requiredPermissions={["loan_option.view"]}>
                  <LoanOption />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/leave-type"
              element={
                <PermissionRoute requiredPermissions={["leave_type.view"]}>
                  <LeaveType />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/commission-type"
              element={
                <PermissionRoute requiredPermissions={["commission_type.view"]}>
                  <CommissionType />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/incentive-types"
              element={
                <PermissionRoute requiredPermissions={["incentive_types.view"]}>
                  <IncentiveTypesSetup />
                </PermissionRoute>
              }
            />
            <Route
              path="/companysetting"
              element={
                <PermissionRoute requiredPermissions={["system_setting.view"]}>
                  <Systemsetting />
                </PermissionRoute>
              }
            />
            <Route
              path="/license-management"
              element={
                <RoleRoute allowedRoles={["superadmin"]}>
                  <SuperadminSettings />
                </RoleRoute>
              }
            />
            <Route
              path="/system-settings/paysheet-design"
              element={<RoleRoute allowedRoles={["superadmin"]}><PaysheetDesign /></RoleRoute>}
            />
            <Route
              path="/user"
              element={
                <PermissionRoute requiredPermissions={["user.view"]}>
                  <User />
                </PermissionRoute>
              }
            />
            <Route
              path="/user/create-user"
              element={
                <PermissionRoute requiredPermissions={["user.create"]}>
                  <CreateUser />
                </PermissionRoute>
              }
            />
            <Route
              path="/user/edit-user"
              element={
                <PermissionRoute requiredPermissions={["user.edit"]}>
                  <EditUser />
                </PermissionRoute>
              }
            />

            <Route
              path="/custom-fields"
              element={
                <PermissionRoute requiredPermissions={["custom_fields.view"]}>
                  <CustomFields />
                </PermissionRoute>
              }
            />

            <Route
              path="/user/permission"
              element={
                <RoleRoute allowedRoles={["admin", "superadmin"]} requiredPermissionMode="role">
                  <PermissionManagement />
                </RoleRoute>
              }
            />
            <Route
              path="/user/permission/user"
              element={
                <RoleRoute requiredPermissionMode="user">
                  <PermissionRoute requiredPermissions={["user.edit"]}>
                    <UserPagePermission />
                  </PermissionRoute>
                </RoleRoute>
              }
            />
            <Route
              path="/payrollsetup/latededuction"
              element={
                <PermissionRoute requiredPermissions={["late_deduction.view"]}>
                  <LateDeduction />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/earlyinallowance"
              element={
                <PermissionRoute permission="early_in_allowance.view">
                  <EarlyInAllowance />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/earlyoutdeduction"
              element={
                <PermissionRoute
                  requiredPermissions={["early_out_deduction.view"]}
                >
                  <EarlyOutDeduction />
                </PermissionRoute>
              }
            />
            <Route
              path="/attendance/management"
              element={
                <PermissionRoute requiredPermissions={["attendance.view"]}>
                  <AttendanceDashboard />
                </PermissionRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <PermissionRoute requiredPermissions={["profile.view"]}>
                  <UserProfile />
                </PermissionRoute>
              }
            />
            <Route
              path="/attendance/leave"
              element={
                <PermissionRoute
                  anyPermissions={["leave.approve", "leave.reject"]}
                >
                  {" "}
                  <Leave />{" "}
                </PermissionRoute>
              }
            />
            <Route
              path="/attendance/leave/create-leave"
              element={
                <PermissionRoute requiredPermissions={["leave.create"]}>
                  <CreateLeave />{" "}
                </PermissionRoute>
              }
            />
            <Route
              path="/attendance/leave/edit-leave"
              element={
                <PermissionRoute requiredPermissions={["leave.edit"]}>
                  {" "}
                  <EditLeave />{" "}
                </PermissionRoute>
              }
            />
            <Route
              path="/payroll/basicsalary"
              element={
                <PermissionRoute requiredPermissions={["basicsalary.view"]}>
                  {" "}
                  <Basicsalary />{" "}
                </PermissionRoute>
              }
            />
            <Route
              path="/payroll/overtime"
              element={
                <PermissionRoute requiredPermissions={["overtime.view"]}>
                  {" "}
                  <Overtime />{" "}
                </PermissionRoute>
              }
            />
            <Route
              path="/payroll/commission"
              element={
                <PermissionRoute requiredPermissions={["commission.view"]}>
                  {" "}
                  <Commission />{" "}
                </PermissionRoute>
              }
            />

            <Route
              path="/payroll/deduction"
              element={
                <PermissionRoute requiredPermissions={["deduction.view"]}>
                  {" "}
                  <Deduction />{" "}
                </PermissionRoute>
              }
            />
            <Route
              path="/payroll/advance"
              element={
                <PermissionRoute requiredPermissions={["advance.view"]}>
                  {" "}
                  <AdvancePayment />{" "}
                </PermissionRoute>
              }
            />
            <Route
              path="/payroll/Late"
              element={
                <PermissionRoute requiredPermissions={["late.view"]}>
                  <LateAbsent key="late" mode="late" />
                </PermissionRoute>
              }
            />
            <Route
              path="/payroll/Absent"
              element={
                <PermissionRoute requiredPermissions={["absent.view"]}>
                  <LateAbsent key="absent" mode="absent" />
                </PermissionRoute>
              }
            />
            <Route
              path="/payroll/LateAbsent"
              element={
                <PermissionRoute requiredPermissions={["late.view"]}>
                  <LateAbsent mode="late" />
                </PermissionRoute>
              }
            />
            <Route
              path="/payroll/EarlyIn"
              element={
                <PermissionRoute requiredPermissions={["early_in.view"]}>
                  <EarlyIn />
                </PermissionRoute>
              }
            />
            <Route
              path="/payroll/EarlyOut"
              element={
                <PermissionRoute requiredPermissions={["early_out.view"]}>
                  {" "}
                  <EarlyOut />{" "}
                </PermissionRoute>
              }
            />
            <Route
              path="/payroll/epf-etf"
              element={
                <PermissionRoute requiredPermissions={["epf_etf.view"]}>
                  {" "}
                  <EPFandETF />{" "}
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/salarysheet"
              element={
                <PermissionRoute requiredPermissions={["salary_sheet.view"]}>
                  <SalarySheet />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/employeesreport"
              element={
                <PermissionRoute
                  requiredPermissions={["reports_employee.view"]}
                >
                  <EmployeeDetailReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/epfreport"
              element={
                <PermissionRoute
                  anyPermissions={["reports_epf.view", "reports_etf.view", "reports_epf.manage", "reports_etf.manage"]}
                >
                  <EPFReport />
                </PermissionRoute>
              }
            />
            <Route path="/Report/epf-six-month" element={<PermissionRoute requiredPermissions={["reports_epf.view"]}><SixMonthEpfReport /></PermissionRoute>} />
            <Route path="/Report/c-report" element={<PermissionRoute requiredPermissions={["reports_epf.view"]}><SixMonthEpfReport /></PermissionRoute>} />
            <Route
              path="/Report/EtfReport"
              element={
                <PermissionRoute
                  anyPermissions={["reports_epf.view", "reports_etf.view", "reports_epf.manage", "reports_etf.manage"]}
                >
                  <EtfReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/loanReport"
              element={
                <PermissionRoute requiredPermissions={["reports_loan.view"]}>
                  <LoanReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/loanInstallmentsReport"
              element={
                <PermissionRoute
                  requiredPermissions={["reports_loan_installments.view"]}
                >
                  <LoanInstallmentsReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/monthlyLoanInstallmentReport"
              element={
                <PermissionRoute requiredPermissions={["reports_loan_installments.view"]}>
                  <MonthlyLoanInstallmentReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report"
              element={
                <PermissionRoute
                  anyPermissions={[
                    "reports_employee.manage",
                    "reports_employee.view",
                    "reports_attendance.manage",
                    "reports_attendance.view",
                    "reports_fingerprint.manage",
                    "reports_fingerprint.view",
                    "reports_leave.manage",
                    "reports_leave.view",
                    "reports_employee_schedule.manage",
                    "reports_employee_schedule.view",
                    "reports_employee_promotion.manage",
                    "reports_employee_promotion.view",
                    "reports_epf.manage",
                    "reports_epf.view",
                    "reports_etf.manage",
                    "reports_etf.view",
                    "reports_loan.manage",
                    "reports_loan.view",
                    "reports_loan_installments.manage",
                    "reports_loan_installments.view",
                    "reports_overtime.manage",
                    "reports_overtime.view",
                    "reports_allowance.manage",
                    "reports_allowance.view",
                    "reports_monthly_salary.manage",
                    "reports_monthly_salary.view",
                    "reports_basicsalary.manage",
                    "reports_basicsalary.view",
                    "reports_deduction.manage",
                    "reports_deduction.view",
                    "reports_commission.manage",
                    "reports_commission.view",
                    "reports_advance.manage",
                    "reports_advance.view",
                  ]}
                >
                  <Reports />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/overtimeReport"
              element={
                <PermissionRoute
                  requiredPermissions={["reports_overtime.view"]}
                >
                  <OvertimeReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/attendanceReport"
              element={
                <PermissionRoute
                  requiredPermissions={["reports_attendance.view"]}
                >
                  <AttendanceReport />
                </PermissionRoute>
              }
            />
            <Route
              path="Reports/salarysheet"
              element={
                <PermissionRoute requiredPermissions={["salary_sheet.view"]}>
                  <SalarySheet />
                </PermissionRoute>
              }
            />
            <Route
              path="/Paysheet"
              element={
                <PermissionRoute requiredPermissions={["salary_sheet.view"]}>
                  <Salary />
                </PermissionRoute>
              }
            />
            <Route path="/paysheet/overtime-payments" element={<PermissionRoute requiredPermissions={["overtime_payments.view"]}><OvertimePayments /></PermissionRoute>} />
            <Route
              path="/payrollsetup/overtimesettings"
              element={
                <PermissionRoute
                  requiredPermissions={["overtime_setting.view"]}
                >
                  <OvertimeSettings />
                </PermissionRoute>
              }
            />
            <Route
              path="/payroll/loan"
              element={
                <PermissionRoute requiredPermissions={["loan.view"]}>
                  <Loan />
                </PermissionRoute>
              }
            />
            <Route
              path="/payroll/loan/create-loan"
              element={
                <PermissionRoute requiredPermissions={["loan.create"]}>
                  <CreateLoan />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/overtimeReport"
              element={
                <PermissionRoute
                  requiredPermissions={["reports_overtime.view"]}
                >
                  <OvertimeReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/leaveReport"
              element={
                <PermissionRoute requiredPermissions={["reports_leave.view"]}>
                  <LeaveReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/employee_schedules"
              element={
                <PermissionRoute
                  requiredPermissions={["employee_schedule.view"]}
                >
                  <Navigate to="/payrollsetup/shift/employee-schedule" replace />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/allowance-rule"
              element={
                <PermissionRoute requiredPermissions={["allowance_rule.view"]}>
                  <Allowances />
                </PermissionRoute>
              }
            />
            <Route
              path="/payrollsetup/holiday-type"
              element={
                <PermissionRoute requiredPermissions={["holiday_type.view"]}>
                  <HolidayType />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/employeeSchedulesReport"
              element={
                <PermissionRoute
                  requiredPermissions={["reports_employee_schedule.view"]}
                >
                  <EmployeeSchedulesReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/allowanceReport"
              element={
                <PermissionRoute
                  requiredPermissions={["reports_allowance.view"]}
                >
                  <AllowanceReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/basicSalaryReport"
              element={
                <PermissionRoute
                  requiredPermissions={["reports_basicsalary.view"]}
                >
                  <BasicSalaryReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/deductionReport"
              element={
                <PermissionRoute
                  requiredPermissions={["reports_deduction.view"]}
                >
                  <DeductionReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/commissionReport"
              element={
                <PermissionRoute
                  requiredPermissions={["reports_commission.view"]}
                >
                  <CommissionReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/advanceReport"
              element={
                <PermissionRoute requiredPermissions={["reports_advance.view"]}>
                  <AdvanceReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/employeePromotionReport"
              element={
                <PermissionRoute
                  requiredPermissions={["reports_employee_promotion.view"]}
                >
                  <EmployeePromotionReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/fingerprintReport"
              element={
                <PermissionRoute
                  requiredPermissions={["reports_fingerprint.view"]}
                >
                  <FingerprintReport />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/earlyOutReport"
              element={
                <PermissionRoute
                  requiredPermissions={["early_out.view", "reports_attendance.view"]}
                >
                  <AttendanceExceptionReport reportType="early_out" />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/earlyInReport"
              element={
                <PermissionRoute
                  requiredPermissions={["early_in.view", "reports_attendance.view"]}
                >
                  <AttendanceExceptionReport reportType="early_in" />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/lateReport"
              element={
                <PermissionRoute
                  requiredPermissions={["late.view", "reports_attendance.view"]}
                >
                  <AttendanceExceptionReport reportType="late" />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/absentReport"
              element={
                <PermissionRoute
                  requiredPermissions={["absent.view", "reports_attendance.view"]}
                >
                  <AttendanceExceptionReport reportType="absent" />
                </PermissionRoute>
              }
            />
            <Route
              path="/Report/assetReport"
              element={
                <PermissionRoute
                  requiredPermissions={["inventory.view", "inventory_assignments.view", "reports_employee.view"]}
                >
                  <AssetReport />
                </PermissionRoute>
              }
            />
            
            <Route
              path="/activity-logs"
              element={
                <RoleRoute allowedRoles={["superadmin"]}>
                  <ActivityLogs />
                </RoleRoute>
              }
            />
            <Route path="/manual-backup" element={<PermissionRoute requiredPermissions={["manual_backup.view"]}><ManualBackup /></PermissionRoute>} />
            
          </Route>
        </Routes>
      </Router>
      </LicenseGate>
    </>
  );
}

export default App;
