import React, { useState, useEffect, useMemo } from "react";
import { usePageHeader } from "components/AppPageHeader";
import { useParams, useNavigate } from "react-router-dom";
import axios from "api/axios";
import { toast } from "react-toastify";
import { motion, AnimatePresence } from "framer-motion";
import {
  User,
  Building,
  CreditCard,
  FileText,
  Calendar,
  Clock,
  Briefcase,
  DollarSign,
  TrendingUp,
  Package,
  Award,
  Phone,
  Mail,
  MapPin,
  CheckCircle,
  XCircle,
  AlertTriangle,
  ChevronRight,
  Download,
  Search,
  ArrowLeft,
  Star,
  ExternalLink,
  Shield,
  Layers,
  FileCheck,
  Eye,
  Filter
} from "lucide-react";
import { Card, CardHeader, CardContent, CardTitle } from "components/ui/Card";
import { Button } from "components/ui/Button";
import { Badge } from "components/ui/Badge";
import { Avatar, AvatarFallback, AvatarImage } from "components/ui/Avatar";
import Breadcrumb from "components/ui/Breadcrumb";
import { PayslipModal } from "components/payslipmodal";

export default function Employee360() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [employeesList, setEmployeesList] = useState([]);
  const [selectedEmpId, setSelectedEmpId] = useState(id || "");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  const [empSearch, setEmpSearch] = useState("");
  const [selectedPayslip, setSelectedPayslip] = useState(null);
  const [salaryYearFilter, setSalaryYearFilter] = useState("all");
  const [salaryPresetFilter, setSalaryPresetFilter] = useState("all");

  // 1. Fetch employee dropdown list
  useEffect(() => {
    const fetchList = async () => {
      try {
        const res = await axios.get("/employee");
        setEmployeesList(res.data || []);
        if (!selectedEmpId && res.data?.length > 0) {
          setSelectedEmpId(String(res.data[0].id));
        }
      } catch (err) {
        console.error("Failed to fetch employee list", err);
      }
    };
    fetchList();
  }, []);

  // Update selectedEmpId if URL param changes
  useEffect(() => {
    if (id && id !== selectedEmpId) {
      setSelectedEmpId(id);
    }
  }, [id]);

  // 2. Fetch full 360 data when selected employee changes
  useEffect(() => {
    if (!selectedEmpId) return;

    const fetch360Data = async () => {
      setLoading(true);
      try {
        const res = await axios.get(`/employees-360/360/${selectedEmpId}`);
        setData(res.data);
      } catch (err) {
        console.error("Failed to fetch 360 data", err);
        toast.error("Failed to load employee 360 profile.");
        setData(null);
      } finally {
        setLoading(false);
      }
    };

    fetch360Data();
  }, [selectedEmpId]);

  const handleSelectEmployee = (empId) => {
    setSelectedEmpId(empId);
    navigate(`/employee/360/${empId}`, { replace: true });
  };

  const filteredEmpOptions = useMemo(() => {
    if (!empSearch) return employeesList.slice(0, 30);
    return employeesList.filter(
      (e) =>
        (e.name || "").toLowerCase().includes(empSearch.toLowerCase()) ||
        (e.employeeId || "").toLowerCase().includes(empSearch.toLowerCase()) ||
        (e.nic || "").toLowerCase().includes(empSearch.toLowerCase())
    ).slice(0, 30);
  }, [employeesList, empSearch]);

  const emp = data?.employee;
  const salary = data?.salary;
  const leaves = data?.leaves;
  const loans = data?.loans || [];
  const assets = data?.assets || [];
  const schedules = data?.schedules || [];
  const promotions = data?.promotions || [];
  const attendance = data?.attendance;
  const customFields = data?.customFieldValues || [];

  const formatCustomFieldValue = (cf) => {
    if (cf.field_type === 'checkbox') {
      const isChecked = cf.field_value === 1 || cf.field_value === '1' || cf.field_value === true || cf.field_value === 'true' || cf.field_value === 'yes' || cf.field_value === 'Yes';
      return (
        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
          isChecked ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
        }`}>
          {isChecked ? "Yes" : "No"}
        </span>
      );
    }
    return cf.field_value || "—";
  };

  // Full Payslips & Multi-Period Calculations
  const allPayslips = useMemo(() => salary?.payslips || [], [salary]);

  const availableSalaryYears = useMemo(() => {
    const yearsSet = new Set();
    allPayslips.forEach(ps => {
      if (ps.year) yearsSet.add(String(ps.year));
    });
    return Array.from(yearsSet).sort((a, b) => b.localeCompare(a));
  }, [allPayslips]);

  const filteredPayslips = useMemo(() => {
    let list = [...allPayslips];

    // Presets filter
    if (salaryPresetFilter === "1m") {
      list = list.slice(0, 1);
    } else if (salaryPresetFilter === "5m") {
      list = list.slice(0, 5);
    } else if (salaryPresetFilter === "12m") {
      list = list.slice(0, 12);
    }

    // Year filter (if specific year selected)
    if (salaryYearFilter !== "all") {
      list = list.filter(ps => String(ps.year) === String(salaryYearFilter));
    }

    return list;
  }, [allPayslips, salaryPresetFilter, salaryYearFilter]);

  // Comprehensive Lifetime Financial Metrics (All records since join date)
  const lifetimeStats = useMemo(() => {
    return allPayslips.reduce(
      (acc, ps) => {
        acc.totalNetPay += Number(ps.resolved_net_pay || ps.net_pay || 0);
        acc.totalGrossPay += Number(ps.resolved_gross_pay || (Number(ps.basic_salary || 0) + Number(ps.total_allowances || 0)));
        acc.totalAllowances += Number(ps.total_allowances || 0);
        acc.totalDeductions += Number(ps.total_deductions || 0);
        acc.totalEpfEmployee += Number(ps.epf_employee || 0);
        acc.totalEpfEmployer += Number(ps.epf_employer || 0);
        acc.totalEtfEmployer += Number(ps.etf_employer || 0);
        acc.count += 1;
        return acc;
      },
      {
        totalNetPay: 0,
        totalGrossPay: 0,
        totalAllowances: 0,
        totalDeductions: 0,
        totalEpfEmployee: 0,
        totalEpfEmployer: 0,
        totalEtfEmployer: 0,
        count: 0,
      }
    );
  }, [allPayslips]);

  // Filtered statistics for currently viewed selection
  const currentViewStats = useMemo(() => {
    return filteredPayslips.reduce(
      (acc, ps) => {
        acc.netPay += Number(ps.resolved_net_pay || ps.net_pay || 0);
        acc.epfEmployee += Number(ps.epf_employee || 0);
        acc.epfEmployer += Number(ps.epf_employer || 0);
        acc.etfEmployer += Number(ps.etf_employer || 0);
        return acc;
      },
      { netPay: 0, epfEmployee: 0, epfEmployer: 0, etfEmployer: 0 }
    );
  }, [filteredPayslips]);

  const handlePrintDossier = () => {
    if (!emp) {
      toast.warn("No employee data to print.");
      return;
    }

    const company = data?.company || {};
    const printWindow = window.open("", "_blank", "width=1050,height=900");
    if (!printWindow) {
      toast.error("Popup blocked! Please allow popups to print the dossier.");
      return;
    }

    const printDate = new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });

    const formatCur = (v) => {
      const n = Number(v) || 0;
      return "Rs. " + n.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const formatDate = (d) => {
      if (!d) return "—";
      try {
        const dt = new Date(d);
        if (isNaN(dt.getTime())) return String(d).slice(0, 10);
        return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
      } catch {
        return String(d).slice(0, 10);
      }
    };

    const currentSchedule = (data?.schedules || []).find(s => s.is_active) || (data?.schedules || [])[0];

    // Resolve employee identity properties accurately
    const empId = emp.employeeId || "—";
    const fullName = emp.nickname?.trim() || [emp.title, emp.firstName, emp.lastName].filter(Boolean).join(" ") || emp.name || emp.full_name || "Employee";
    const designation = emp.position || emp.designation || "Designation Unassigned";
    const department = emp.department || "General";
    const branch = emp.branch || "Head Office";
    const statusText = emp.status === "active" || emp.status === "Active" ? "ACTIVE" : (emp.status || "ACTIVE").toUpperCase();
    const photoUrl = emp.imageUrl || emp.image || emp.photo || "";
    const initials = `${(emp.firstName?.[0] || emp.name?.[0] || 'E')}${(emp.lastName?.[0] || '')}`.toUpperCase();

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>Employee Dossier - ${empId} - ${fullName}</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 10mm 12mm 10mm 12mm;
          }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            color: #0f172a;
            background: #ffffff;
            margin: 0;
            padding: 0;
            font-size: 11px;
            line-height: 1.4;
          }
          .dossier-wrapper {
            max-width: 820px;
            margin: 0 auto;
          }
          /* Header */
          .header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 2px solid #0f172a;
            padding-bottom: 10px;
            margin-bottom: 14px;
          }
          .company-info h1 {
            font-size: 17px;
            font-weight: 800;
            color: #0f172a;
            margin: 0 0 2px 0;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .company-info p {
            margin: 0;
            font-size: 10px;
            color: #475569;
          }
          .dossier-badge {
            text-align: right;
          }
          .dossier-title {
            font-size: 12px;
            font-weight: 800;
            color: #1e40af;
            letter-spacing: 0.5px;
            text-transform: uppercase;
            margin: 0;
          }
          .dossier-date {
            font-size: 9.5px;
            color: #64748b;
            margin-top: 2px;
          }

          /* Profile Banner / Executive Summary */
          .profile-banner {
            display: flex;
            gap: 14px;
            background: #f8fafc;
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            padding: 12px;
            margin-bottom: 14px;
          }
          .avatar-box {
            width: 76px;
            height: 76px;
            border-radius: 8px;
            border: 1px solid #cbd5e1;
            overflow: hidden;
            background: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
          }
          .avatar-box img {
            width: 100%;
            height: 100%;
            object-fit: cover;
          }
          .avatar-placeholder {
            font-size: 24px;
            font-weight: 800;
            color: #1e3a8a;
          }
          .profile-main {
            flex: 1;
          }
          .profile-header-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
          }
          .profile-name {
            font-size: 16px;
            font-weight: 800;
            color: #0f172a;
            margin: 0;
          }
          .status-pill {
            font-size: 9px;
            font-weight: 700;
            padding: 2px 7px;
            border-radius: 9999px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            background: #dcfce7;
            color: #15803d;
            border: 1px solid #86efac;
          }
          .profile-subtext {
            font-size: 10.5px;
            color: #475569;
            margin-top: 1px;
            font-weight: 500;
          }
          .profile-quick-grid {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 8px;
            margin-top: 8px;
            padding-top: 8px;
            border-top: 1px dashed #cbd5e1;
          }
          .quick-stat {
            font-size: 9.5px;
          }
          .quick-stat-label {
            color: #64748b;
            text-transform: uppercase;
            font-weight: 700;
            font-size: 8px;
          }
          .quick-stat-val {
            font-weight: 700;
            color: #0f172a;
            margin-top: 1px;
          }

          /* Sections */
          .section {
            margin-bottom: 12px;
            page-break-inside: avoid;
          }
          .section-heading {
            font-size: 10.5px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: #1e293b;
            border-bottom: 1px solid #94a3b8;
            padding-bottom: 3px;
            margin-bottom: 6px;
            display: flex;
            align-items: center;
            justify-content: space-between;
          }

          /* Info Grids */
          .info-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 5px 12px;
            background: #ffffff;
            padding: 2px 0;
          }
          .info-item {
            display: flex;
            flex-direction: column;
          }
          .info-item.col-2 {
            grid-column: span 2;
          }
          .info-item.col-3 {
            grid-column: span 3;
          }
          .info-label {
            font-size: 8.5px;
            font-weight: 700;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.3px;
          }
          .info-value {
            font-size: 10.5px;
            color: #0f172a;
            font-weight: 600;
            margin-top: 1px;
          }

          /* Tables */
          table.data-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 9.5px;
            margin-top: 4px;
          }
          table.data-table th {
            background: #f1f5f9;
            color: #334155;
            font-weight: 700;
            text-transform: uppercase;
            font-size: 8px;
            padding: 4px 6px;
            text-align: left;
            border: 1px solid #cbd5e1;
          }
          table.data-table td {
            padding: 4px 6px;
            border: 1px solid #e2e8f0;
            color: #1e293b;
          }
          table.data-table tr:nth-child(even) td {
            background: #fafafa;
          }

          /* Signatures block */
          .signatures {
            margin-top: 20px;
            padding-top: 14px;
            border-top: 1px solid #cbd5e1;
            display: flex;
            justify-content: space-between;
            page-break-inside: avoid;
          }
          .sig-col {
            width: 190px;
            text-align: center;
          }
          .sig-line {
            border-bottom: 1px solid #0f172a;
            margin-bottom: 5px;
            height: 32px;
          }
          .sig-label {
            font-size: 9px;
            font-weight: 700;
            color: #475569;
            text-transform: uppercase;
          }
          .footer-note {
            margin-top: 14px;
            text-align: center;
            font-size: 8px;
            color: #94a3b8;
          }
        </style>
      </head>
      <body>
        <div class="dossier-wrapper">
          <!-- Header -->
          <div class="header">
            <div class="company-info">
              <h1>${company.company_name || company.name || "EL-TORO ROOFING PRODUCTS LTD"}</h1>
              <p>${company.address || "Corporate Head Office"} ${company.phone ? "• Tel: " + company.phone : ""} ${company.email ? "• Email: " + company.email : ""}</p>
            </div>
            <div class="dossier-badge">
              <div class="dossier-title">EMPLOYEE 360° DOSSIER</div>
              <div class="dossier-date">Generated: ${printDate}</div>
            </div>
          </div>

          <!-- Profile Banner -->
          <div class="profile-banner">
            <div class="avatar-box">
              ${photoUrl
        ? `<img src="${photoUrl}" alt="${fullName}" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';" /><div class="avatar-placeholder" style="display:none;">${initials}</div>`
        : `<div class="avatar-placeholder">${initials}</div>`}
            </div>
            <div class="profile-main">
              <div class="profile-header-row">
                <div>
                  <h2 class="profile-name">${fullName}</h2>
                  <div class="profile-subtext">
                    <strong>${empId}</strong> &nbsp;•&nbsp; 
                    ${designation} &nbsp;•&nbsp; 
                    ${department} &nbsp;•&nbsp; 
                    ${branch}
                  </div>
                </div>
                <span class="status-pill">${statusText}</span>
              </div>

              <div class="profile-quick-grid">
                <div class="quick-stat">
                  <div class="quick-stat-label">Basic Salary</div>
                  <div class="quick-stat-val">${salary?.current?.basic_salary ? formatCur(salary.current.basic_salary) : "—"}</div>
                </div>
                <div class="quick-stat">
                  <div class="quick-stat-label">EPF No.</div>
                  <div class="quick-stat-val">${emp.epfNo || emp.epf_no || emp.epf_number || (emp.epf_active === 1 ? "Active" : "—")}</div>
                </div>
                <div class="quick-stat">
                  <div class="quick-stat-label">Active Shift</div>
                  <div class="quick-stat-val">${currentSchedule?.shift_name || "Standard Shift"}</div>
                </div>
                <div class="quick-stat">
                  <div class="quick-stat-label">Present (Month)</div>
                  <div class="quick-stat-val">${attendance?.stats?.presentDays || 0} Days</div>
                </div>
              </div>
            </div>
          </div>

          <!-- 1. Personal & Identity -->
          <div class="section">
            <div class="section-heading">Personal & Contact Identification</div>
            <div class="info-grid">
              <div class="info-item">
                <span class="info-label">NIC / National ID</span>
                <span class="info-value">${emp.nic || "—"}</span>
              </div>
              <div class="info-item">
                <span class="info-label">Date of Birth / Age</span>
                <span class="info-value">${formatDate(emp.dateOfBirth || emp.dob)} ${emp.dateOfBirth ? `(${Math.floor((new Date() - new Date(emp.dateOfBirth)) / 31557600000)} yrs)` : ""}</span>
              </div>
              <div class="info-item">
                <span class="info-label">Gender / Marital</span>
                <span class="info-value">${(emp.gender || "—").toUpperCase()} / ${emp.marital_status || emp.maritalStatus || "Single"}</span>
              </div>

              <div class="info-item">
                <span class="info-label">Mobile Phone</span>
                <span class="info-value">${emp.phone || emp.mobile || "—"}</span>
              </div>
              <div class="info-item">
                <span class="info-label">Email Address</span>
                <span class="info-value">${emp.email || "—"}</span>
              </div>
              <div class="info-item">
                <span class="info-label">Biometric / Badge ID</span>
                <span class="info-value">${emp.card_id || emp.biometric_id || emp.device_enrollment_id || "—"}</span>
              </div>

              <div class="info-item col-2">
                <span class="info-label">Residential Address</span>
                <span class="info-value">${emp.address || emp.residential_address || "—"}</span>
              </div>
              <div class="info-item">
                <span class="info-label">Emergency Contact</span>
                <span class="info-value">${emp.emergencyContactName ? `${emp.emergencyContactName} (${emp.emergencyContactPhone || emp.emergencyContactRelationship || ""})` : (emp.emergencyContactPhone || "—")}</span>
              </div>
            </div>
          </div>

          <!-- 2. Employment & Job Details -->
          <div class="section">
            <div class="section-heading">Employment & Organization Placement</div>
            <div class="info-grid">
              <div class="info-item">
                <span class="info-label">Staff Category / Type</span>
                <span class="info-value">${(emp.employeeTypeNames && emp.employeeTypeNames.length > 0) ? emp.employeeTypeNames.join(", ") : (emp.staff_type || "Permanent")}</span>
              </div>
              <div class="info-item">
                <span class="info-label">Date Joined</span>
                <span class="info-value">${formatDate(emp.dateJoined || emp.joined_date || emp.date_joined)}</span>
              </div>
              <div class="info-item">
                <span class="info-label">Service Tenure</span>
                <span class="info-value">${emp.dateJoined ? `${((new Date() - new Date(emp.dateJoined)) / (365.25 * 24 * 60 * 60 * 1000)).toFixed(1)} Years` : "—"}</span>
              </div>

              <div class="info-item">
                <span class="info-label">Department</span>
                <span class="info-value">${department}</span>
              </div>
              <div class="info-item">
                <span class="info-label">Designation</span>
                <span class="info-value">${designation}</span>
              </div>
              <div class="info-item">
                <span class="info-label">Branch / Worksite</span>
                <span class="info-value">${branch}</span>
              </div>
            </div>
          </div>

          <!-- 3. Compensation & Statutory Framework -->
          <div class="section">
            <div class="section-heading">Compensation Structure & Statutory Setup</div>
            <div class="info-grid">
              <div class="info-item">
                <span class="info-label">Active Basic Salary</span>
                <span class="info-value" style="color: #1e3a8a;">${salary?.current?.basic_salary ? formatCur(salary.current.basic_salary) : "—"}</span>
              </div>
              <div class="info-item">
                <span class="info-label">Salary Model</span>
                <span class="info-value">${(emp.salary_type || "Monthly").toUpperCase()}</span>
              </div>
              <div class="info-item">
                <span class="info-label">Disbursement Mode</span>
                <span class="info-value">${emp.paymentMethod || emp.payment_method || "Bank Transfer"}</span>
              </div>

              <div class="info-item">
                <span class="info-label">EPF Applicability</span>
                <span class="info-value">${(emp.epf_active === 1 || emp.epf_active === "1" || emp.epfNo) ? `Applicable (${emp.epfNo || "Enrolled"})` : "Exempt"}</span>
              </div>
              <div class="info-item">
                <span class="info-label">Statutory Contributions</span>
                <span class="info-value">EPF: 8% (Emp) / 12% (Empr) • ETF: 3%</span>
              </div>
              <div class="info-item">
                <span class="info-label">Bank & Account</span>
                <span class="info-value">${emp.bankName || "—"} • ${emp.accountNumber || emp.bank_account_no || "—"}</span>
              </div>
              <div class="info-item">
                <span class="info-label">Total Career Cycles Processed</span>
                <span class="info-value font-bold">${lifetimeStats.count} Month(s) Since Joining</span>
              </div>
              <div class="info-item">
                <span class="info-label">Lifetime Net Take-Home</span>
                <span class="info-value font-bold" style="color: #15803d;">${formatCur(lifetimeStats.totalNetPay)}</span>
              </div>
              <div class="info-item">
                <span class="info-label">Lifetime EPF Accumulation</span>
                <span class="info-value font-bold" style="color: #1e3a8a;">${formatCur(lifetimeStats.totalEpfEmployee + lifetimeStats.totalEpfEmployer)}</span>
              </div>
            </div>
          </div>

          <!-- 4. Schedule & Attendance Summary -->
          <div class="section">
            <div class="section-heading">Work Schedule & Recent Attendance (Snapshot)</div>
            <div class="info-grid">
              <div class="info-item">
                <span class="info-label">Assigned Shift</span>
                <span class="info-value">${currentSchedule?.shift_name || "Standard Shift"} (${currentSchedule?.start_time ? currentSchedule.start_time.slice(0, 5) : "08:00"} - ${currentSchedule?.end_time ? currentSchedule.end_time.slice(0, 5) : "17:00"})</span>
              </div>
              <div class="info-item">
                <span class="info-label">Days Present / Absent</span>
                <span class="info-value" style="color: #15803d;">${attendance?.stats?.presentDays || 0} Present</span> / <span style="color: #b91c1c;">${attendance?.stats?.absentDays || 0} Absent</span>
              </div>
              <div class="info-item">
                <span class="info-label">Cumulative OT / Late</span>
                <span class="info-value">${attendance?.stats?.totalOtHours || 0} hrs OT • ${attendance?.stats?.totalLateMinutes || 0}m Late</span>
              </div>
            </div>
          </div>

          <!-- 5. Leave Entitlements & Balances -->
          ${(leaves?.entitlements || []).length > 0 ? `
          <div class="section">
            <div class="section-heading">Annual Leave Quota & Utilisation (${new Date().getFullYear()})</div>
            <table class="data-table">
              <thead>
                <tr>
                  <th>Leave Category</th>
                  <th style="text-align: right;">Total Allocated</th>
                  <th style="text-align: right;">Days Utilised</th>
                  <th style="text-align: right;">Remaining Balance</th>
                </tr>
              </thead>
              <tbody>
                ${leaves.entitlements.map(l => {
          const name = l.name || l.leave_type_name || l.category || "Leave";
          const total = Number(l.default_days ?? l.entitled_days ?? 0);
          const taken = Number(l.taken_days ?? l.used_days ?? 0);
          const balance = Math.max(0, total - taken);
          return `
                    <tr>
                      <td><strong>${name}</strong></td>
                      <td style="text-align: right;">${total} Days</td>
                      <td style="text-align: right; color: #b91c1c;">${taken} Days</td>
                      <td style="text-align: right; font-weight: 700; color: #15803d;">${balance} Days</td>
                    </tr>
                  `;
        }).join('')}
              </tbody>
            </table>
          </div>` : ''}

          <!-- 6. Assigned Assets -->
          ${(data?.assets || []).length > 0 ? `
          <div class="section">
            <div class="section-heading">Assigned Corporate Assets & Hardware</div>
            <table class="data-table">
              <thead>
                <tr>
                  <th>Asset Item</th>
                  <th>Code / Serial</th>
                  <th>Category</th>
                  <th>Issue Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${data.assets.map(a => `
                  <tr>
                    <td><strong>${a.item_name}</strong></td>
                    <td>${a.asset_code || "—"}</td>
                    <td>${a.category_name || "General"}</td>
                    <td>${formatDate(a.issue_date)}</td>
                    <td>${a.actual_return_date ? 'Returned' : 'In Custody'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>` : ''}

          <!-- Signatures block -->
          <div class="signatures">
            <div class="sig-col">
              <div class="sig-line"></div>
              <div class="sig-label">Employee Signature</div>
            </div>
            <div class="sig-col">
              <div class="sig-line"></div>
              <div class="sig-label">HR / Department Head</div>
            </div>
            <div class="sig-col">
              <div class="sig-line"></div>
              <div class="sig-label">Authorised Director</div>
            </div>
          </div>

          <div class="footer-note">
            Confidential Document — Generated from ${company.company_name || "Payroll Management System"}. For internal enterprise records only.
          </div>
        </div>

        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 300);
          };
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  };

  const tabs = [
    { id: "overview", label: "Overview", icon: Layers },
    { id: "personal", label: "Personal & Contact", icon: User },
    { id: "employment", label: "Employment & Job", icon: Briefcase },
    { id: "salary", label: "Salary & Payslips", icon: DollarSign },
    { id: "attendance", label: "Attendance & Shifts", icon: Clock },
    { id: "leaves", label: "Leaves", icon: Calendar },
    { id: "loans", label: "Loans", icon: CreditCard },
    { id: "assets", label: "Assigned Assets", icon: Package },
    { id: "promotions", label: "Career & Promotions", icon: TrendingUp },
    { id: "documents", label: "Documents", icon: FileCheck },
  ];

  usePageHeader(
    {
      actions: (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/employee/management")}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium shadow-sm transition-all active:scale-[0.98] shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Back</span>
          </button>

          <div className="relative w-full sm:w-64 lg:w-72">
            <Search className="w-4 h-4 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={selectedEmpId}
              onChange={(e) => handleSelectEmployee(e.target.value)}
              className="w-full h-9 pl-9 pr-3 rounded-lg border-[1.5px] border-blue-300 bg-blue-50 hover:bg-blue-100/70 hover:border-blue-400 text-xs sm:text-[13px] font-semibold text-slate-900 shadow-[0_2px_8px_-2px_rgba(37,99,235,0.18)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all cursor-pointer"
            >
              <option value="" disabled>Search / Select Employee...</option>
              {employeesList.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.employeeId} - {e.nickname?.trim() || e.name || `${e.firstName} ${e.lastName}`}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handlePrintDossier}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-[13px] font-medium shadow-sm transition-all active:scale-[0.98] shrink-0"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Print Dossier</span>
          </button>
        </div>
      ),
    },
    [selectedEmpId, employeesList, emp]
  );

  return (
    <div className="space-y-4 w-full pb-8">

      {loading && (
        <div className="flex flex-col items-center justify-center p-10 sm:p-16 bg-white rounded-2xl border border-slate-100 shadow-xs space-y-3">
          <div className="w-10 h-10 border-3 border-blue-500/20 border-t-blue-600 rounded-full animate-spin" />
          <p className="text-slate-500 font-medium text-sm text-center px-4">Gathering 360° Employee Intelligence...</p>
        </div>
      )}

      {!loading && !emp && (
        <div className="p-8 sm:p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-xs">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto mb-2" />
          <h3 className="text-base font-bold text-slate-800">No Employee Selected or Found</h3>
          <p className="text-slate-500 text-xs mt-1">Please pick an employee from the dropdown above.</p>
        </div>
      )}

      {!loading && emp && (
        <>
          {/* ── Modern High-Density Executive Profile Banner ── */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-xl p-3 sm:p-4 text-white shadow-md relative overflow-hidden border border-slate-800">
            <div className="absolute right-0 top-0 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              {/* Left Identity Core */}
              <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0">
                <Avatar className="w-14 h-14 sm:w-20 sm:h-20 rounded-xl border-2 border-white/20 shadow-md shrink-0 overflow-hidden bg-white/10">
                  <AvatarImage src={emp.imageUrl} alt={emp.firstName} className="object-cover" />
                  <AvatarFallback className="text-xl sm:text-2xl font-black bg-gradient-to-br from-blue-500 to-indigo-600 text-white">
                    {emp.firstName?.[0]}{emp.lastName?.[0]}
                  </AvatarFallback>
                </Avatar>

                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-2xl font-black tracking-tight text-white break-words">
                      {emp.nickname?.trim() || `${emp.title ? `${emp.title} ` : ""}${emp.firstName} ${emp.lastName}`}
                    </h2>
                    <Badge className="bg-blue-500/20 text-blue-200 border-blue-400/30 text-[11px] px-2 py-0 font-mono">
                      {emp.employeeId}
                    </Badge>
                    <Badge
                      className={`text-[11px] px-2 py-0 border ${emp.status === "active"
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                          : emp.status === "pending_rejoin"
                            ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                            : "bg-rose-500/20 text-rose-300 border-rose-500/40"
                        }`}
                    >
                      {emp.status === "active" ? "Active" : emp.status === "pending_rejoin" ? "Pending Rejoin" : "Inactive"}
                    </Badge>
                  </div>

                  <p className="text-xs text-indigo-200 flex flex-wrap items-center gap-1.5 font-medium">
                    <span className="text-white font-semibold">{emp.position || "No Designation"}</span>
                    <span>•</span>
                    <span>{emp.department || "General"}</span>
                    <span>•</span>
                    <span>{emp.branch || "Head Office"}</span>
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300 pt-0.5">
                    {emp.email && (
                      <span className="flex items-center gap-1 min-w-0">
                        <Mail className="w-3 h-3 text-blue-400 shrink-0" /> <span className="truncate max-w-[180px] sm:max-w-none">{emp.email}</span>
                      </span>
                    )}
                    {emp.phone && (
                      <span className="flex items-center gap-1">
                        <Phone className="w-3 h-3 text-emerald-400 shrink-0" /> {emp.phone}
                      </span>
                    )}
                    {emp.nic && (
                      <span className="flex items-center gap-1">
                        <Shield className="w-3 h-3 text-purple-400 shrink-0" /> NIC: {emp.nic}
                      </span>
                    )}
                    {emp.dateJoined && (
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-amber-400 shrink-0" /> Joined: {new Date(emp.dateJoined).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Quick Glassmorphic Metrics Box */}
              <div className="grid grid-cols-2 sm:grid-cols-4 xl:flex xl:flex-nowrap items-center gap-2 xl:gap-3 bg-white/5 border border-white/10 p-2.5 rounded-lg backdrop-blur-sm self-stretch xl:self-center">
                <div className="px-2.5 py-1 text-center sm:border-r border-white/10">
                  <span className="text-[10px] text-slate-400 block uppercase tracking-wider font-semibold">Salary Type</span>
                  <span className="text-xs font-bold text-white uppercase">{emp.salary_type || "Monthly"}</span>
                </div>

                <div className="px-2.5 py-1 text-center sm:border-r border-white/10">
                  <span className="text-[10px] text-slate-400 block uppercase tracking-wider font-semibold">EPF Active</span>
                  <span className="text-xs font-bold text-emerald-400">{emp.epf_active === 1 || emp.epf_active === "1" ? (emp.epfNo || "Yes") : "No"}</span>
                </div>

                <div className="px-2.5 py-1 text-center sm:border-r border-white/10">
                  <span className="text-[10px] text-slate-400 block uppercase tracking-wider font-semibold">Payment</span>
                  <span className="text-xs font-bold text-white truncate max-w-[90px] block mx-auto">{emp.paymentMethod || "Bank"}</span>
                </div>

                <div className="px-2.5 py-1 text-center">
                  <span className="text-[10px] text-slate-400 block uppercase tracking-wider font-semibold">Rating</span>
                  <div className="flex items-center justify-center gap-0.5 mt-0.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-3 h-3 ${(Number(emp.rating) || 3) >= star ? "fill-amber-400 text-amber-400" : "text-white/20"
                          }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ── Slim High-Density KPI Row ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* 1. Basic Salary */}
            <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-xs flex items-center justify-between gap-2 border-l-3 border-l-blue-500">
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Current Basic Pay</p>
                <h4 className="text-base font-black text-slate-800 mt-0.5 break-words">
                  Rs. {Number(salary?.current?.basic_salary || emp.basicSalary || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </h4>
                <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                  {salary?.current?.effective_from ? `Since ${new Date(salary.current.effective_from).toLocaleDateString()}` : "Active Rate"}
                </p>
              </div>
              <div className="p-2 bg-blue-50 text-blue-600 rounded-lg shrink-0">
                <DollarSign className="w-5 h-5" />
              </div>
            </div>

            {/* 2. Monthly Attendance */}
            <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-xs flex items-center justify-between gap-2 border-l-3 border-l-emerald-500">
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">This Month Attendance</p>
                <h4 className="text-base font-black text-emerald-700 mt-0.5">
                  {attendance?.stats?.presentDays || 0} Days Present
                </h4>
                <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                  Late: {attendance?.stats?.totalLateMinutes || 0}m • OT: {attendance?.stats?.totalOtHours || 0}h
                </p>
              </div>
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
                <Clock className="w-5 h-5" />
              </div>
            </div>

            {/* 3. Leave Entitlement Taken */}
            <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-xs flex items-center justify-between gap-2 border-l-3 border-l-amber-500">
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Leaves Taken ({new Date().getFullYear()})</p>
                <h4 className="text-base font-black text-slate-800 mt-0.5">
                  {leaves?.entitlements?.reduce((acc, l) => acc + Number(l.taken_days || 0), 0) || 0} Days
                </h4>
                <p className="text-[10px] text-amber-600 font-medium mt-0.5 truncate">
                  {leaves?.entitlements?.length || 0} Leave Categories
                </p>
              </div>
              <div className="p-2 bg-amber-50 text-amber-600 rounded-lg shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
            </div>

            {/* 4. Active Loans & Assets */}
            <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-xs flex items-center justify-between gap-2 border-l-3 border-l-purple-500">
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Assigned Inventory</p>
                <h4 className="text-base font-black text-slate-800 mt-0.5">
                  {assets.filter(a => !a.actual_return_date).length} Active Assets
                </h4>
                <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                  {loans.filter(l => l.remaining_balance > 0).length} Active Loan(s)
                </p>
              </div>
              <div className="p-2 bg-purple-50 text-purple-600 rounded-lg shrink-0">
                <Package className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* ── Modern Dense Tab Bar (scrolls horizontally on mobile) ── */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-1.5">
            <div className="flex sm:flex-wrap gap-1 overflow-x-auto no-scrollbar">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${isActive
                        ? "bg-blue-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                      }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${isActive ? "text-white" : "text-slate-400"}`} />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── TAB CONTENTS ── */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-3 sm:p-5">
            <AnimatePresence mode="wait">
              {/* ─────────────────────────────────────────────────────────────
                  TAB: OVERVIEW
              ─────────────────────────────────────────────────────────────── */}
              {activeTab === "overview" && (
                <motion.div
                  key="overview"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* Left Column: Core Identity & Organization (7 cols) */}
                    <div className="lg:col-span-7 space-y-3 min-w-0">
                      <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider border-b border-slate-100 pb-1.5 flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-blue-600" /> Identity & Employment Details
                      </h3>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                        <div className="p-2 bg-slate-50/70 hover:bg-slate-50 rounded-lg border border-slate-100 transition-colors min-w-0">
                          <span className="text-[10px] text-slate-400 block uppercase font-semibold">Department</span>
                          <span className="font-semibold text-slate-800 break-words">{emp.department || "—"}</span>
                        </div>
                        <div className="p-2 bg-slate-50/70 hover:bg-slate-50 rounded-lg border border-slate-100 transition-colors min-w-0">
                          <span className="text-[10px] text-slate-400 block uppercase font-semibold">Designation</span>
                          <span className="font-semibold text-slate-800 break-words">{emp.position || "—"}</span>
                        </div>
                        <div className="p-2 bg-slate-50/70 hover:bg-slate-50 rounded-lg border border-slate-100 transition-colors min-w-0">
                          <span className="text-[10px] text-slate-400 block uppercase font-semibold">Branch</span>
                          <span className="font-semibold text-slate-800 break-words">{emp.branch || "—"}</span>
                        </div>
                        <div className="p-2 bg-slate-50/70 hover:bg-slate-50 rounded-lg border border-slate-100 transition-colors min-w-0">
                          <span className="text-[10px] text-slate-400 block uppercase font-semibold">Payment Method</span>
                          <span className="font-semibold text-slate-800 break-words">{emp.paymentMethod || "Bank Transfer"}</span>
                        </div>
                        <div className="p-2 bg-slate-50/70 hover:bg-slate-50 rounded-lg border border-slate-100 transition-colors min-w-0">
                          <span className="text-[10px] text-slate-400 block uppercase font-semibold">Date Joined</span>
                          <span className="font-semibold text-slate-800">
                            {emp.dateJoined ? new Date(emp.dateJoined).toLocaleDateString() : "—"}
                          </span>
                        </div>
                        <div className="p-2 bg-slate-50/70 hover:bg-slate-50 rounded-lg border border-slate-100 transition-colors min-w-0">
                          <span className="text-[10px] text-slate-400 block uppercase font-semibold">EPF Applicable</span>
                          <span className="font-semibold text-slate-800 break-words">
                            {emp.epf_active === 1 || emp.epf_active === "1" ? `Yes (${emp.epfNo || "Active"})` : "No"}
                          </span>
                        </div>
                      </div>

                      {/* Career timeline integrated directly in left column */}
                      <div className="pt-2 space-y-2">
                        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                          <TrendingUp className="w-3.5 h-3.5 text-purple-600" /> Career Journey & Milestone Log
                        </h4>
                        {promotions.length > 0 ? (
                          <div className="border border-slate-100 rounded-lg divide-y divide-slate-100 overflow-hidden text-xs">
                            {promotions.slice(0, 3).map((p) => (
                              <div key={p.id} className="p-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 hover:bg-slate-50/80 transition-colors">
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-800 break-words">{p.designation_name || "Role Update"}</p>
                                  <p className="text-[10px] text-slate-400 break-words">
                                    {p.department_name} • {p.branch_name} • Effective {new Date(p.effective_date).toLocaleDateString()}
                                  </p>
                                </div>
                                <Badge variant="outline" className="text-[10px] capitalize px-1.5 py-0 self-start sm:self-auto shrink-0">{p.change_type || "Promotion"}</Badge>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="p-2 bg-slate-50/50 rounded-lg border border-dashed border-slate-200 text-[11px] text-slate-400">
                            No promotions recorded. Serving in current initial position.
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right Column: Work Schedule, Banking & Emergency (5 cols) */}
                    <div className="lg:col-span-5 space-y-3 min-w-0">
                      <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider border-b border-slate-100 pb-1.5 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-emerald-600" /> Schedule, Banking & Contact
                      </h3>
                      <div className="space-y-2">
                        {schedules.length > 0 ? (
                          <div className="p-2.5 bg-emerald-50/50 border border-emerald-100/80 rounded-lg space-y-1">
                            <div className="flex justify-between items-center">
                              <span className="text-[10px] uppercase font-bold text-emerald-700">Active Shift</span>
                              <Badge className="bg-emerald-600 text-white text-[10px] px-1.5 py-0 font-medium">Assigned</Badge>
                            </div>
                            <h4 className="text-xs font-bold text-slate-800">{schedules[0].shift_name}</h4>
                            <p className="text-[11px] text-slate-600">
                              Weekdays: {schedules[0].start_time?.slice(0, 5)} - {schedules[0].end_time?.slice(0, 5)}
                            </p>
                          </div>
                        ) : (
                          <div className="p-2 bg-slate-50/70 border border-slate-100 rounded-lg text-xs text-slate-500">
                            Following company default general shift schedule.
                          </div>
                        )}

                        {/* Banking Quick Snapshot */}
                        <div className="p-2.5 bg-slate-50/70 rounded-lg border border-slate-100 space-y-1 text-xs">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Bank Details</span>
                          <div className="flex flex-wrap justify-between items-center gap-x-2 gap-y-0.5">
                            <span className="text-slate-600">Bank:</span>
                            <span className="font-semibold text-slate-800 break-words text-right">{emp.bankName || "Not configured"}</span>
                          </div>
                          <div className="flex flex-wrap justify-between items-center gap-x-2 gap-y-0.5">
                            <span className="text-slate-600">Account No:</span>
                            <span className="font-mono font-bold text-blue-700 break-all text-right">{emp.accountNumber || "—"}</span>
                          </div>
                        </div>

                        {/* Emergency Contact Snippet */}
                        <div className="p-2.5 bg-slate-50/70 rounded-lg border border-slate-100 space-y-1 text-xs">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Emergency Contact</span>
                          <div className="flex flex-wrap justify-between items-center gap-x-2 gap-y-0.5">
                            <span className="text-slate-600 break-words">{emp.emergencyContactName || "Not Provided"}</span>
                            <span className="font-mono font-bold text-slate-700 text-[11px]">{emp.emergencyContactPhone || "—"}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* ─────────────────────────────────────────────────────────────
                  TAB: PERSONAL & CONTACT
              ─────────────────────────────────────────────────────────────── */}
              {activeTab === "personal" && (
                <motion.div
                  key="personal"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Full Name</label>
                      <p className="text-sm font-semibold text-slate-800 break-words">{emp.nickname?.trim() || `${emp.title} ${emp.firstName} ${emp.lastName}`}</p>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">National Identity Card (NIC)</label>
                      <p className="text-sm font-semibold text-slate-800 font-mono break-all">{emp.nic || "—"}</p>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Date of Birth</label>
                      <p className="text-sm font-semibold text-slate-800">
                        {emp.dateOfBirth ? `${new Date(emp.dateOfBirth).toLocaleDateString()} (${Math.floor((new Date() - new Date(emp.dateOfBirth)) / 31557600000)} yrs)` : "—"}
                      </p>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Gender</label>
                      <p className="text-sm font-semibold text-slate-800 capitalize">{emp.gender || "—"}</p>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Primary Phone</label>
                      <p className="text-sm font-semibold text-slate-800 break-words">{emp.phone || "—"}</p>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Email Address</label>
                      <p className="text-sm font-semibold text-slate-800 break-all">{emp.email || "—"}</p>
                    </div>
                    <div className="space-y-1 md:col-span-2 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Residential Address</label>
                      <p className="text-sm font-semibold text-slate-800 break-words">{emp.address || "—"}</p>
                    </div>
                  </div>

                  {/* Emergency Contact Section */}
                  <div className="border-t pt-5">
                    <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-4 flex items-center gap-2">
                      <Phone className="w-4 h-4 text-rose-500" /> Emergency Contact Person
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-100">
                      <div className="min-w-0">
                        <span className="text-xs text-slate-400 block">Contact Name</span>
                        <span className="font-semibold text-slate-800 text-sm break-words">{emp.emergencyContactName || "—"}</span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs text-slate-400 block">Relationship</span>
                        <span className="font-semibold text-slate-800 text-sm break-words">{emp.emergencyContactRelationship || "—"}</span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs text-slate-400 block">Phone Number</span>
                        <span className="font-semibold text-slate-800 text-sm font-mono break-words">{emp.emergencyContactPhone || "—"}</span>
                      </div>
                    </div>
                  </div>

                  {/* Custom Fields for Personal Info */}
                  {customFields.filter(cf => cf.tab_assignment === "Personal Info").length > 0 && (
                    <div className="border-t pt-5">
                      <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-4">Additional Custom Attributes</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {customFields.filter(cf => cf.tab_assignment === "Personal Info").map(cf => (
                          <div key={cf.id} className="p-3 bg-slate-50 rounded-lg border min-w-0">
                            <span className="text-xs text-slate-400 block">{cf.field_name}</span>
                            <div className="font-medium text-slate-800 text-sm break-words mt-0.5">{formatCustomFieldValue(cf)}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}

              {/* ─────────────────────────────────────────────────────────────
                  TAB: EMPLOYMENT & JOB
              ─────────────────────────────────────────────────────────────── */}
              {activeTab === "employment" && (
                <motion.div
                  key="employment"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Employee ID / Code</label>
                      <p className="text-sm font-bold text-blue-700 font-mono break-all">{emp.employeeId}</p>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Card ID (Biometric Fingerprint)</label>
                      <p className="text-sm font-semibold text-slate-800 font-mono break-all">{emp.card_id || "Not Assigned"}</p>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Department</label>
                      <p className="text-sm font-semibold text-slate-800 break-words">{emp.department || "—"}</p>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Designation / Role</label>
                      <p className="text-sm font-semibold text-slate-800 break-words">{emp.position || "—"}</p>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Branch / Work Location</label>
                      <p className="text-sm font-semibold text-slate-800 break-words">{emp.branch || "—"}</p>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Staff / Employee Types</label>
                      <div className="flex flex-wrap gap-1 mt-0.5">
                        {emp.employeeTypeNames && emp.employeeTypeNames.length > 0 ? (
                          emp.employeeTypeNames.map((t, idx) => (
                            <Badge key={idx} variant="outline" className="bg-slate-50 text-slate-700">{t}</Badge>
                          ))
                        ) : (
                          <span className="text-sm text-slate-500">Standard</span>
                        )}
                      </div>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Date of Joining</label>
                      <p className="text-sm font-semibold text-slate-800">
                        {emp.dateJoined ? new Date(emp.dateJoined).toLocaleDateString() : "—"}
                      </p>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Salary Computation Type</label>
                      <Badge className="bg-blue-100 text-blue-800 border-blue-200 uppercase">{emp.salary_type || "Monthly"}</Badge>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Performance Rating</label>
                      <div className="flex items-center gap-1 mt-1">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-4 h-4 ${(Number(emp.rating) || 3) >= s ? "fill-amber-400 text-amber-400" : "text-slate-200"
                              }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Custom Fields for Employment */}
                  {customFields.filter(cf => cf.tab_assignment === "Employment").length > 0 && (
                    <div className="border-t pt-5">
                      <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-4">Job Custom Attributes</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {customFields.filter(cf => cf.tab_assignment === "Employment").map(cf => (
                          <div key={cf.id} className="p-3 bg-slate-50 rounded-lg border min-w-0">
                            <span className="text-xs text-slate-400 block">{cf.field_name}</span>
                            <div className="font-medium text-slate-800 text-sm break-words mt-0.5">{formatCustomFieldValue(cf)}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}

              {/* ─────────────────────────────────────────────────────────────
                  TAB: SALARY & PAYSLIPS
              ─────────────────────────────────────────────────────────────── */}
              {activeTab === "salary" && (
                <motion.div
                  key="salary"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  {/* Salary Configuration & Statutory Setup Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* 1. Basic Pay & Increment */}
                    <div className="p-4 bg-gradient-to-br from-blue-50/80 to-indigo-50/50 border border-blue-200/80 rounded-xl space-y-2 min-w-0">
                      <div className="flex justify-between items-start gap-2">
                        <span className="text-[10px] uppercase font-bold text-blue-600 tracking-wider">Active Basic Pay Setup</span>
                        <Badge className="bg-blue-600 text-white text-[10px] uppercase font-mono px-2 py-0 shrink-0">
                          {salary?.current?.salary_type || emp.salary_type || "Monthly"}
                        </Badge>
                      </div>
                      <h3 className="text-lg sm:text-xl font-black text-slate-800 break-words">
                        Rs. {Number(salary?.current?.basic_salary || emp.basicSalary || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </h3>
                      <div className="text-[11px] text-slate-500 space-y-0.5 border-t border-blue-100 pt-1.5">
                        <p>Effective: {salary?.current?.effective_from ? new Date(salary.current.effective_from).toLocaleDateString() : "Joining Date"}</p>
                        {salary?.current?.daily_rate > 0 && <p className="font-semibold text-slate-700">Daily Rate: Rs. {Number(salary.current.daily_rate).toLocaleString()}</p>}
                        {salary?.current?.shift_rate > 0 && <p className="font-semibold text-slate-700">Shift Rate: Rs. {Number(salary.current.shift_rate).toLocaleString()}</p>}
                      </div>
                    </div>

                    {/* 2. Statutory Contributions (EPF / ETF Rates) */}
                    <div className="p-4 bg-slate-50/80 border border-slate-200/80 rounded-xl space-y-2 min-w-0">
                      <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block">Statutory Rates (EPF & ETF)</span>
                      <div className="grid grid-cols-3 gap-2 text-center pt-1">
                        <div className="p-2 bg-white rounded-lg border border-slate-100 shadow-2xs">
                          <span className="text-[10px] text-slate-400 block font-semibold">EPF Emp</span>
                          <span className="text-sm font-black text-rose-600 font-mono">
                            {salary?.current?.epf_rate_employee || "8.00"}%
                          </span>
                        </div>
                        <div className="p-2 bg-white rounded-lg border border-slate-100 shadow-2xs">
                          <span className="text-[10px] text-slate-400 block font-semibold">EPF Co.</span>
                          <span className="text-sm font-black text-slate-700 font-mono">
                            {salary?.current?.epf_rate_employer || "12.00"}%
                          </span>
                        </div>
                        <div className="p-2 bg-white rounded-lg border border-slate-100 shadow-2xs">
                          <span className="text-[10px] text-slate-400 block font-semibold">ETF Co.</span>
                          <span className="text-sm font-black text-blue-700 font-mono">
                            {salary?.current?.etf_rate || "3.00"}%
                          </span>
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-400 pt-1 text-center font-medium">
                        EPF Active: <span className="font-semibold text-emerald-600">{emp.epf_active === 1 || emp.epf_active === "1" ? `Yes (No: ${emp.epfNo || "—"})` : "No"}</span>
                      </p>
                    </div>

                    {/* 3. Fixed Incentives & Allowances */}
                    <div className="p-4 bg-slate-50/80 border border-slate-200/80 rounded-xl space-y-2 min-w-0">
                      <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block">Associated Fixed Incentives</span>
                      {salary?.current?.incentive_details ? (
                        <div className="space-y-1.5 text-xs max-h-24 overflow-y-auto pr-1">
                          {salary.current.incentive_details.split(";;;").map((inc, i) => {
                            const [name, amount] = inc.split(":::");
                            return (
                              <div key={i} className="flex justify-between items-center gap-2 p-1.5 bg-white rounded-md border border-slate-100 text-slate-600">
                                <span className="font-medium text-[11px] truncate">{name}</span>
                                <span className="font-semibold font-mono text-[11px] text-blue-700 shrink-0">Rs. {Number(amount).toLocaleString()}</span>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="p-3 bg-white rounded-lg border border-dashed border-slate-200 text-center text-xs text-slate-400">
                          No fixed incentive addons configured.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Lifetime Financial Summary (From Join Date to Present) */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        Lifetime Financial Footprint (Since Join Date: {emp.dateJoined ? new Date(emp.dateJoined).toLocaleDateString() : "Beginning"})
                      </span>
                      <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200 font-mono">
                        {lifetimeStats.count} Total Payroll Cycle(s)
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
                        <span className="text-[10px] text-slate-400 block font-semibold uppercase">Total Net Paid Out</span>
                        <h4 className="text-base font-black text-emerald-600 font-mono mt-0.5">
                          Rs. {lifetimeStats.totalNetPay.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </h4>
                        <span className="text-[10px] text-slate-400">Lifetime Take-Home</span>
                      </div>

                      <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
                        <span className="text-[10px] text-slate-400 block font-semibold uppercase">Total Gross Earned</span>
                        <h4 className="text-base font-black text-slate-800 font-mono mt-0.5">
                          Rs. {lifetimeStats.totalGrossPay.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </h4>
                        <span className="text-[10px] text-slate-400">Basic + Allowances</span>
                      </div>

                      <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
                        <span className="text-[10px] text-slate-400 block font-semibold uppercase">Total EPF Accumulation</span>
                        <h4 className="text-base font-black text-blue-700 font-mono mt-0.5">
                          Rs. {(lifetimeStats.totalEpfEmployee + lifetimeStats.totalEpfEmployer).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </h4>
                        <span className="text-[10px] text-slate-400">Emp: {lifetimeStats.totalEpfEmployee.toLocaleString()} | Co: {lifetimeStats.totalEpfEmployer.toLocaleString()}</span>
                      </div>

                      <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
                        <span className="text-[10px] text-slate-400 block font-semibold uppercase">Total ETF Employer</span>
                        <h4 className="text-base font-black text-purple-700 font-mono mt-0.5">
                          Rs. {lifetimeStats.totalEtfEmployer.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </h4>
                        <span className="text-[10px] text-slate-400">3% Company Contribution</span>
                      </div>
                    </div>
                  </div>

                  {/* Past Payslips Archive Table with Multi-Range Filters */}
                  <div className="space-y-3 pt-2">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 pb-1 border-b border-slate-100">
                      <div>
                        <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                          <DollarSign className="w-4 h-4 text-emerald-600" /> Monthly Salary History & Generated Payslips
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Showing {filteredPayslips.length} of {allPayslips.length} paysheets from join date ({emp.dateJoined ? new Date(emp.dateJoined).toLocaleDateString() : "—"}) to present
                        </p>
                      </div>

                      {/* Filters: Quick Period Buttons & Year Dropdown */}
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Quick Presets */}
                        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
                          <button
                            onClick={() => { setSalaryPresetFilter("all"); setSalaryYearFilter("all"); }}
                            className={`px-2.5 py-1 rounded-md transition-all ${
                              salaryPresetFilter === "all" && salaryYearFilter === "all"
                                ? "bg-white text-blue-700 shadow-2xs font-bold"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            All Time (Full)
                          </button>
                          <button
                            onClick={() => { setSalaryPresetFilter("1m"); setSalaryYearFilter("all"); }}
                            className={`px-2.5 py-1 rounded-md transition-all ${
                              salaryPresetFilter === "1m"
                                ? "bg-white text-blue-700 shadow-2xs font-bold"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            Last 1 Month
                          </button>
                          <button
                            onClick={() => { setSalaryPresetFilter("5m"); setSalaryYearFilter("all"); }}
                            className={`px-2.5 py-1 rounded-md transition-all ${
                              salaryPresetFilter === "5m"
                                ? "bg-white text-blue-700 shadow-2xs font-bold"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            Last 5 Months
                          </button>
                          <button
                            onClick={() => { setSalaryPresetFilter("12m"); setSalaryYearFilter("all"); }}
                            className={`px-2.5 py-1 rounded-md transition-all ${
                              salaryPresetFilter === "12m"
                                ? "bg-white text-blue-700 shadow-2xs font-bold"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            Last 12 Months
                          </button>
                        </div>

                        {/* Specific Year Selector */}
                        {availableSalaryYears.length > 0 && (
                          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs">
                            <Filter className="w-3.5 h-3.5 text-slate-400" />
                            <span className="text-[11px] text-slate-500 font-medium">Year:</span>
                            <select
                              value={salaryYearFilter}
                              onChange={(e) => {
                                setSalaryYearFilter(e.target.value);
                                setSalaryPresetFilter("custom");
                              }}
                              className="bg-transparent text-slate-800 font-semibold focus:outline-none cursor-pointer text-xs"
                            >
                              <option value="all">All Years</option>
                              {availableSalaryYears.map((yr) => (
                                <option key={yr} value={yr}>
                                  {yr}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    </div>

                    {filteredPayslips.length > 0 ? (
                      <div className="border border-slate-200/80 rounded-xl overflow-x-auto shadow-2xs bg-white">
                        <table className="w-full min-w-[900px] text-xs text-left">
                          <thead className="bg-slate-50 text-slate-600 uppercase font-bold text-[10px] tracking-wider border-b">
                            <tr>
                              <th className="p-2.5">Period</th>
                              <th className="p-2.5 text-right">Basic Pay</th>
                              <th className="p-2.5 text-right">Allowances</th>
                              <th className="p-2.5 text-right">Deductions</th>
                              <th className="p-2.5 text-right">EPF (8%)</th>
                              <th className="p-2.5 text-right">EPF Co.(12%)</th>
                              <th className="p-2.5 text-right">ETF Co.(3%)</th>
                              <th className="p-2.5 text-right">Net Pay</th>
                              <th className="p-2.5 text-center">Status</th>
                              <th className="p-2.5 text-center">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-slate-700">
                            {filteredPayslips.map((ps) => {
                              // Safely parse details for Payslip modal
                              let allowancesList = [];
                              let deductionsList = [];
                              try {
                                allowancesList = typeof ps.allowances_details === 'string' ? JSON.parse(ps.allowances_details || '[]') : (ps.allowances_details || []);
                              } catch (e) { }
                              try {
                                deductionsList = typeof ps.deductions_details === 'string' ? JSON.parse(ps.deductions_details || '[]') : (ps.deductions_details || []);
                              } catch (e) { }

                              const payslipModalData = {
                                ...ps,
                                employeeId: emp.employeeId,
                                employeeName: emp.nickname?.trim() || `${emp.firstName} ${emp.lastName}`,
                                employee: emp,
                                month: ps.month,
                                year: ps.year,
                                basicSalary: ps.basic_salary || ps.basicSalary,
                                totalAllowances: ps.total_allowances,
                                totalDeductions: ps.total_deductions,
                                netPay: ps.resolved_net_pay || ps.net_pay,
                                allowances: allowancesList,
                                deductions: deductionsList,
                                epfEmployer: ps.epf_employer,
                                etfEmployer: ps.etf_employer,
                              };

                              return (
                                <tr key={ps.id} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="p-2.5 font-bold text-slate-800 font-mono whitespace-nowrap">
                                    {ps.period_month || `${ps.year}-${String(ps.month).padStart(2, '0')}`}
                                  </td>
                                  <td className="p-2.5 text-right font-mono font-medium">
                                    Rs. {Number(ps.basic_salary || ps.basicSalary || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="p-2.5 text-right font-mono text-blue-600 font-medium">
                                    +Rs. {Number(ps.total_allowances || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="p-2.5 text-right font-mono text-rose-500 font-medium">
                                    -Rs. {Number(ps.total_deductions || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="p-2.5 text-right font-mono text-slate-500">
                                    Rs. {Number(ps.epf_employee || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="p-2.5 text-right font-mono text-slate-400">
                                    Rs. {Number(ps.epf_employer || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="p-2.5 text-right font-mono text-slate-400">
                                    Rs. {Number(ps.etf_employer || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="p-2.5 text-right font-mono font-black text-emerald-600 text-[13px]">
                                    Rs. {Number(ps.resolved_net_pay || ps.net_pay || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="p-2.5 text-center">
                                    <Badge
                                      variant={ps.status === "Paid" ? "default" : "outline"}
                                      className={`text-[10px] px-2 py-0 whitespace-nowrap ${ps.status === "Paid"
                                          ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                          : "bg-amber-50 text-amber-800 border-amber-200"
                                        }`}
                                    >
                                      {ps.status || "Pending"}
                                    </Badge>
                                  </td>
                                  <td className="p-2.5 text-center">
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => setSelectedPayslip(payslipModalData)}
                                      className="h-7 px-2 text-blue-600 hover:text-blue-800 hover:bg-blue-50 text-xs font-semibold gap-1 whitespace-nowrap"
                                      title="View Detailed Payslip"
                                    >
                                      <Eye className="w-3.5 h-3.5" /> Payslip
                                    </Button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          {/* Aggregate Summary Footer for Selected View */}
                          <tfoot className="bg-slate-50/90 font-bold border-t border-slate-200 text-slate-800 text-[11px]">
                            <tr>
                              <td className="p-2.5 font-bold">Total ({filteredPayslips.length})</td>
                              <td className="p-2.5 text-right font-mono">—</td>
                              <td className="p-2.5 text-right font-mono">—</td>
                              <td className="p-2.5 text-right font-mono">—</td>
                              <td className="p-2.5 text-right font-mono text-slate-600">
                                Rs. {currentViewStats.epfEmployee.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className="p-2.5 text-right font-mono text-slate-600">
                                Rs. {currentViewStats.epfEmployer.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className="p-2.5 text-right font-mono text-slate-600">
                                Rs. {currentViewStats.etfEmployer.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className="p-2.5 text-right font-mono text-emerald-700 font-black">
                                Rs. {currentViewStats.netPay.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td colSpan={2}></td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    ) : (
                      <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                        No monthly salary sheets found for this selected timeframe.
                      </div>
                    )}
                  </div>
                </motion.div>
              )}

              {/* ─────────────────────────────────────────────────────────────
                  TAB: ATTENDANCE & SHIFTS
              ─────────────────────────────────────────────────────────────── */}
              {activeTab === "attendance" && (
                <motion.div
                  key="attendance"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                    <div className="p-3 sm:p-4 bg-emerald-50 rounded-xl border border-emerald-100">
                      <span className="text-xs text-emerald-700 font-semibold block uppercase">Present Days (Month)</span>
                      <span className="text-xl sm:text-2xl font-black text-emerald-800">{attendance?.stats?.presentDays || 0}</span>
                    </div>
                    <div className="p-3 sm:p-4 bg-rose-50 rounded-xl border border-rose-100">
                      <span className="text-xs text-rose-700 font-semibold block uppercase">Absent Days (Month)</span>
                      <span className="text-xl sm:text-2xl font-black text-rose-800">{attendance?.stats?.absentDays || 0}</span>
                    </div>
                    <div className="p-3 sm:p-4 bg-amber-50 rounded-xl border border-amber-100">
                      <span className="text-xs text-amber-700 font-semibold block uppercase">Late Minutes (Month)</span>
                      <span className="text-xl sm:text-2xl font-black text-amber-800">{attendance?.stats?.totalLateMinutes || 0} m</span>
                    </div>
                    <div className="p-3 sm:p-4 bg-blue-50 rounded-xl border border-blue-100">
                      <span className="text-xs text-blue-700 font-semibold block uppercase">Overtime (Month)</span>
                      <span className="text-xl sm:text-2xl font-black text-blue-800">{attendance?.stats?.totalOtHours || 0} hrs</span>
                    </div>
                  </div>

                  {/* Attendance Log Table */}
                  <div className="space-y-3">
                    <h3 className="text-base font-bold text-slate-800">Recent Attendance Logs (Last 60 Days)</h3>
                    {attendance?.records && attendance.records.length > 0 ? (
                      <div className="border rounded-xl overflow-x-auto shadow-sm">
                        <table className="w-full min-w-[640px] text-sm text-left">
                          <thead className="bg-slate-50 text-slate-600 text-xs uppercase font-semibold border-b">
                            <tr>
                              <th className="p-3">Date</th>
                              <th className="p-3">Status</th>
                              <th className="p-3">Clock In</th>
                              <th className="p-3">Clock Out</th>
                              <th className="p-3 text-right">Late (Mins)</th>
                              <th className="p-3 text-right">Early Out (Mins)</th>
                              <th className="p-3 text-right">OT Hours</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y text-slate-700">
                            {attendance.records.map((rec, i) => (
                              <tr key={i} className="hover:bg-slate-50">
                                <td className="p-3 font-semibold text-slate-800 whitespace-nowrap">{rec.date}</td>
                                <td className="p-3">
                                  <Badge
                                    className={
                                      rec.status === "Present"
                                        ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                        : rec.status === "Absent"
                                          ? "bg-rose-100 text-rose-800 border-rose-200"
                                          : "bg-amber-100 text-amber-800 border-amber-200"
                                    }
                                  >
                                    {rec.status}
                                  </Badge>
                                </td>
                                <td className="p-3 font-mono text-xs whitespace-nowrap">{rec.clock_in ? rec.clock_in.slice(11, 16) : "—"}</td>
                                <td className="p-3 font-mono text-xs whitespace-nowrap">{rec.clock_out ? rec.clock_out.slice(11, 16) : "—"}</td>
                                <td className="p-3 text-right font-mono text-amber-600">{rec.late_minutes || 0}</td>
                                <td className="p-3 text-right font-mono text-orange-600">{rec.early_leave_minutes || 0}</td>
                                <td className="p-3 text-right font-mono font-semibold text-blue-600">
                                  {Number(rec.overtime_hours || 0).toFixed(1)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500 italic">No attendance records logged for this employee yet.</p>
                    )}
                  </div>
                </motion.div>
              )}

              {/* ─────────────────────────────────────────────────────────────
                  TAB: LEAVES
              ─────────────────────────────────────────────────────────────── */}
              {activeTab === "leaves" && (
                <motion.div
                  key="leaves"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  {/* Category Breakdown Cards */}
                  <div>
                    <h3 className="text-base font-bold text-slate-800 mb-3">Leave Category Balances ({new Date().getFullYear()})</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                      {leaves?.entitlements?.map((cat) => {
                        const total = Number(cat.default_days) || 0;
                        const taken = Number(cat.taken_days) || 0;
                        const remaining = Math.max(0, total - taken);

                        return (
                          <div key={cat.id} className="p-4 bg-slate-50 border rounded-xl space-y-2">
                            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider block break-words">{cat.name}</span>
                            <div className="flex justify-between items-end">
                              <span className="text-2xl font-black text-blue-700">{remaining}</span>
                              <span className="text-xs text-slate-400 font-medium">of {total} Allowed</span>
                            </div>
                            <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                              <div
                                className="bg-blue-600 h-full rounded-full"
                                style={{ width: `${total > 0 ? Math.min(100, (taken / total) * 100) : 0}%` }}
                              />
                            </div>
                            <span className="text-[11px] text-slate-400 block text-right">{taken} days taken</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Detailed Leave History */}
                  <div className="space-y-3 border-t pt-4">
                    <h3 className="text-base font-bold text-slate-800">Leave Application History</h3>
                    {leaves?.recent && leaves.recent.length > 0 ? (
                      <div className="border rounded-xl overflow-x-auto shadow-sm">
                        <table className="w-full min-w-[720px] text-sm text-left">
                          <thead className="bg-slate-50 text-slate-600 text-xs uppercase font-semibold border-b">
                            <tr>
                              <th className="p-3">Type</th>
                              <th className="p-3">From</th>
                              <th className="p-3">To</th>
                              <th className="p-3">Days</th>
                              <th className="p-3">Day Type</th>
                              <th className="p-3">Reason</th>
                              <th className="p-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y text-slate-700">
                            {leaves.recent.map((l) => (
                              <tr key={l.id} className="hover:bg-slate-50">
                                <td className="p-3 font-semibold text-slate-800 whitespace-nowrap">{l.leave_type_name}</td>
                                <td className="p-3 whitespace-nowrap">{new Date(l.start_date).toLocaleDateString()}</td>
                                <td className="p-3 whitespace-nowrap">{new Date(l.end_date).toLocaleDateString()}</td>
                                <td className="p-3 font-bold font-mono">{l.total_days}</td>
                                <td className="p-3 capitalize whitespace-nowrap">{l.day_type || "Full"}</td>
                                <td className="p-3 text-slate-500 max-w-xs truncate">{l.reason || "—"}</td>
                                <td className="p-3">
                                  <Badge
                                    className={
                                      l.status === "Approved"
                                        ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                        : l.status === "Rejected"
                                          ? "bg-rose-100 text-rose-800 border-rose-200"
                                          : "bg-amber-100 text-amber-800 border-amber-200"
                                    }
                                  >
                                    {l.status}
                                  </Badge>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500 italic">No leaves taken.</p>
                    )}
                  </div>
                </motion.div>
              )}

              {/* ─────────────────────────────────────────────────────────────
                  TAB: LOANS
              ─────────────────────────────────────────────────────────────── */}
              {activeTab === "loans" && (
                <motion.div
                  key="loans"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <h3 className="text-base font-bold text-slate-800">Company Loan & Advance Records</h3>
                  {loans.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {loans.map((loan) => (
                        <div key={loan.id} className="p-4 sm:p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                          <div className="flex justify-between items-start gap-2">
                            <div className="min-w-0">
                              <span className="text-xs font-mono font-bold text-blue-600 block break-all">{loan.loanID}</span>
                              <h4 className="text-base sm:text-lg font-bold text-slate-800 break-words">
                                Rs. {Number(loan.finalAmount).toLocaleString()}
                              </h4>
                            </div>
                            <Badge
                              className={`shrink-0 ${loan.remaining_balance <= 0
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-800"
                                }`}
                            >
                              {loan.remaining_balance <= 0 ? "Fully Paid" : "Active Repayment"}
                            </Badge>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 pt-2 border-t">
                            <div className="min-w-0">
                              <span className="text-slate-400 block">Monthly Installment:</span>
                              <span className="font-semibold text-slate-800 font-mono break-words">
                                Rs. {Number(loan.installmentAmount).toLocaleString()}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <span className="text-slate-400 block">Remaining Balance:</span>
                              <span className="font-bold text-rose-600 font-mono break-words">
                                Rs. {Number(loan.remaining_balance).toLocaleString()}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <span className="text-slate-400 block">Progress:</span>
                              <span className="font-semibold text-slate-800">
                                {loan.paid_installments} / {loan.total_installments} Months
                              </span>
                            </div>
                            <div className="min-w-0">
                              <span className="text-slate-400 block">Applied Date:</span>
                              <span className="font-semibold text-slate-800">
                                {new Date(loan.created_at).toLocaleDateString()}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-8 text-center bg-slate-50 rounded-xl border text-sm text-slate-500">
                      No loan records associated with this employee.
                    </div>
                  )}
                </motion.div>
              )}

              {/* ─────────────────────────────────────────────────────────────
                  TAB: ASSIGNED ASSETS
              ─────────────────────────────────────────────────────────────── */}
              {activeTab === "assets" && (
                <motion.div
                  key="assets"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <h3 className="text-base font-bold text-slate-800">Company Hardware & Physical Assets</h3>
                  {assets.length > 0 ? (
                    <div className="border rounded-xl overflow-x-auto shadow-sm">
                      <table className="w-full min-w-[760px] text-sm text-left">
                        <thead className="bg-slate-50 text-slate-600 text-xs uppercase font-semibold border-b">
                          <tr>
                            <th className="p-3">Asset Code</th>
                            <th className="p-3">Item Name</th>
                            <th className="p-3">Category</th>
                            <th className="p-3">Description</th>
                            <th className="p-3">Issue Date</th>
                            <th className="p-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y text-slate-700">
                          {assets.map((asset) => (
                            <tr key={asset.assignment_id} className="hover:bg-slate-50">
                              <td className="p-3 font-mono font-bold text-blue-700 whitespace-nowrap">{asset.asset_code}</td>
                              <td className="p-3 font-semibold text-slate-800">{asset.item_name}</td>
                              <td className="p-3 text-slate-500">{asset.category_name || "General"}</td>
                              <td className="p-3 text-xs text-slate-600 max-w-xs truncate">{asset.description || "—"}</td>
                              <td className="p-3 whitespace-nowrap">{asset.issue_date ? new Date(asset.issue_date).toLocaleDateString() : "—"}</td>
                              <td className="p-3">
                                {asset.actual_return_date ? (
                                  <Badge variant="outline" className="text-slate-500">Returned</Badge>
                                ) : (
                                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">Possessed</Badge>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-8 text-center bg-slate-50 rounded-xl border text-sm text-slate-500">
                      No assets currently assigned to this employee.
                    </div>
                  )}
                </motion.div>
              )}

              {/* ─────────────────────────────────────────────────────────────
                  TAB: PROMOTIONS & CAREER
              ─────────────────────────────────────────────────────────────── */}
              {activeTab === "promotions" && (
                <motion.div
                  key="promotions"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <h3 className="text-base font-bold text-slate-800">Promotion, Department & Designation Chain</h3>
                  {promotions.length > 0 ? (
                    <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                      {promotions.map((p, idx) => (
                        <div key={p.id} className="relative group">
                          <div className="absolute -left-6 top-1.5 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white shadow" />
                          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 hover:border-blue-300 transition-colors">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2">
                              <h4 className="text-base font-bold text-slate-800 break-words">
                                {p.designation_name || "Role Update"}
                              </h4>
                              <span className="text-xs font-semibold text-blue-600 shrink-0">
                                Effective: {new Date(p.effective_date).toLocaleDateString()}
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600">
                              <div className="min-w-0"><span className="font-semibold text-slate-400 block">Department:</span> {p.department_name}</div>
                              <div className="min-w-0"><span className="font-semibold text-slate-400 block">Branch:</span> {p.branch_name}</div>
                              <div className="min-w-0"><span className="font-semibold text-slate-400 block">Type:</span> {p.change_type || "Stint"}</div>
                            </div>
                            {p.reason && (
                              <p className="mt-2 text-xs text-slate-500 italic border-t pt-2 break-words">Reason: {p.reason}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500 italic">No historical promotion records logged.</p>
                  )}
                </motion.div>
              )}

              {/* ─────────────────────────────────────────────────────────────
                  TAB: DOCUMENTS
              ─────────────────────────────────────────────────────────────── */}
              {activeTab === "documents" && (
                <motion.div
                  key="documents"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <h3 className="text-base font-bold text-slate-800">Employee Uploaded Records & Attachments</h3>
                  {emp.documents && emp.documents.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                      {emp.documents.map((doc, idx) => (
                        <div key={idx} className="p-4 bg-slate-50 border rounded-xl flex items-center justify-between gap-3 hover:shadow-sm transition-shadow">
                          <div className="flex items-center gap-3 overflow-hidden min-w-0">
                            <FileText className="w-8 h-8 text-blue-600 shrink-0" />
                            <div className="truncate min-w-0">
                              <p className="text-sm font-semibold text-slate-800 truncate">{doc.name || "Attachment"}</p>
                              <p className="text-xs text-slate-400">Document {idx + 1}</p>
                            </div>
                          </div>
                          {doc.url && (
                            <a
                              href={doc.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 bg-white text-blue-600 hover:bg-blue-50 border rounded-lg shrink-0 transition-colors"
                              title="Open Document"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-8 text-center bg-slate-50 rounded-xl border text-sm text-slate-500">
                      No files or identity documents uploaded for this employee.
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ── Formal Payslip Modal ── */}
          {selectedPayslip && (
            <PayslipModal
              payslip={selectedPayslip}
              isOpen={!!selectedPayslip}
              onClose={() => setSelectedPayslip(null)}
              companySettings={data?.company || {}}
            />
          )}
        </>
      )}
    </div>
  );
}
