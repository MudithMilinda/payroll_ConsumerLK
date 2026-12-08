import React, { useState, useEffect } from "react";
import { Card, CardHeader, CardContent } from "components/ui/Card";
import { Avatar, AvatarFallback, AvatarImage } from "components/ui/Avatar";
import { Button } from "components/ui/Button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "components/ui/Tabs";
import {
  X,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Building2,
  User,
  Award,
  GraduationCap,
  Banknote,
  Briefcase,
  FileText,
  Package,
  CreditCard,
  Shield,
  AlertCircle,
  Edit,
  Eye,
  Download,
} from "lucide-react";
import { Badge } from "components/ui/Badge";
import axios from "api/axios";
import EmployeeAssets from "./EmployeeAssets";
import { motion, AnimatePresence } from "framer-motion";

const documentSections = [
  {
    label: "Personal Documents",
    fields: ["NIC / Passport", "Birth Certificate", "Driving License"]
  },
  {
    label: "Employment Documents",
    fields: ["Appointment Letter", "Experience Letters", "Previous Payslips"]
  },
  {
    label: "Education & Certifications",
    fields: ["O/L Certificate", "A/L Certificate", "Degree Certificate"]
  },
  {
    label: "Bank & Tax Details",
    fields: ["Bank Document", "TIN Certificate", "EPF/ETF Number"]
  },
  {
    label: "Medical & Emergency",
    fields: ["Medical Certificate", "Blood Group Report", "Emergency Contact Form"]
  }
];

const ViewEmployee = ({ employeeId, onClose }) => {
  const [employee, setEmployee] = useState(null);
  const [assetCount, setAssetCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    async function fetchEmployeeData() {
      try {
        const res = await axios.get(`/employee/${employeeId}`);
        const data = res.data;

        setEmployee({
          ...data,
          name: data.nickname?.trim() || `${data.title || ""} ${data.firstName} ${data.lastName}`.trim(),
          employeeId: data.employeeId,
          card_id: data.card_id,
          designation: data.position,
          branchName: data.branch,
          employeeType: data.employeeType,
          employeeTypeNames: Array.isArray(data.employeeTypeNames)
            ? data.employeeTypeNames
            : (typeof data.employeeTypeNames === "string" && data.employeeTypeNames.length > 0
              ? data.employeeTypeNames.split(",")
              : (data.employeeType ? [data.employeeType] : [])),
          paymentMethod: data.paymentMethod,
          salary_type: data.salary_type || "N/A",
          documents: Array.isArray(data.documents) ? data.documents : [],
          custom_fields: data.custom_fields || []
        });
      } catch (err) {
        setError(err.response?.data?.message || err.message);
      } finally {
        setLoading(false);
      }
    }

    async function fetchAssetsCount() {
      try {
        const res = await axios.get(`/assets/employee/${employeeId}`);
        setAssetCount(res.data.length);
      } catch (err) {
        console.error("Error fetching asset count:", err);
      }
    }

    if (employeeId) {
      fetchEmployeeData();
      fetchAssetsCount();
    }
  }, [employeeId]);

  if (loading) return <div className="text-lg text-center">Loading...</div>;
  if (error) return <div className="text-center text-red-600">Error: {error}</div>;
  if (!employee) return null;

  const renderCustomFieldsView = (tabName) => {
    if (!employee.custom_fields) return null;
    const fieldsForTab = employee.custom_fields.filter(cf => cf.tab_assignment === tabName);
    if (!fieldsForTab.length) return null;

    return (
      <div className="col-span-full mt-4 pt-4 border-t border-dashed border-gray-200">
        <h4 className="text-sm font-semibold text-gray-800 mb-4 tracking-wide uppercase">Custom Fields</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-6">
          {fieldsForTab.map(cf => {
            if (cf.field_type === 'file') {
              let fileData = cf.value;
              try {
                if (typeof fileData === 'string' && fileData.startsWith('{')) {
                  fileData = JSON.parse(fileData);
                }
              } catch (e) { }

              const isValidFile = fileData && (
                (typeof fileData === 'string' && fileData.startsWith('http')) ||
                fileData.url ||
                fileData.path
              );

              const fileUrl = typeof fileData === 'object' ? (fileData?.url || fileData?.path) : (typeof fileData === 'string' && fileData.startsWith('http') ? fileData : null);

              return (
                <div key={cf.id} className="flex flex-col gap-1.5">
                  <span className="text-sm text-slate-500">{cf.field_name}</span>
                  {isValidFile && fileUrl ? (
                    <div className="flex items-center gap-4 mt-1">
                      <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700 hover:underline">
                        <Eye size={16} /> View
                      </a>
                      <a href={fileUrl} download className="flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:text-indigo-700 hover:underline">
                        <Download size={16} /> Download
                      </a>
                    </div>
                  ) : (
                    <span className="text-slate-300 italic font-normal">Not provided</span>
                  )}
                </div>
              );
            }
            if (cf.field_type === 'checkbox') {
              const isChecked = cf.value === 1 || cf.value === '1' || cf.value === true || cf.value === 'true' || cf.value === 'yes' || cf.value === 'Yes';
              return (
                <div key={cf.id} className="flex flex-col gap-1.5">
                  <span className="text-sm text-slate-500">{cf.field_name}</span>
                  <div>
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      isChecked
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }`}>
                      {isChecked ? "Yes" : "No"}
                    </span>
                  </div>
                </div>
              );
            }
            return (
              <DetailItem key={cf.id} label={cf.field_name} value={typeof cf.value === 'object' ? JSON.stringify(cf.value) : cf.value} />
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-2 bg-slate-900/60 backdrop-blur-sm sm:p-6 md:p-12"
      >
        <motion.div
          initial={{ scale: 0.98, opacity: 0, y: 10 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.98, opacity: 0, y: 10 }}
          transition={{ type: "tween", ease: "circOut", duration: 0.4 }}
          className="relative bg-white w-full max-w-6xl max-h-[94vh] md:max-h-[90vh] overflow-hidden rounded-2xl sm:rounded-[24px] shadow-2xl flex flex-col"
        >
          {/* Mobile close button - always visible at the top while the modal scrolls */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="md:hidden absolute top-3 right-3 z-30 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Mobile: whole card scrolls (stacked). Desktop: two independent scrolling columns */}
          <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-y-auto md:overflow-hidden">
            {/* Left Sidebar - Profile Summary */}
            <div className="w-full md:w-72 lg:w-80 bg-[#0f172a] border-b md:border-b-0 md:border-r border-slate-800 flex flex-col shrink-0 md:overflow-y-auto relative text-white overflow-hidden">
              <div className="pointer-events-none absolute -top-20 -left-16 h-56 w-56 rounded-full bg-blue-600/20 blur-3xl" />

              <div className="px-5 pb-6 pt-12 sm:px-6 md:p-7 flex flex-col items-center text-center relative z-10">
                <Avatar className="w-24 h-24 md:w-28 md:h-28 rounded-2xl ring-2 ring-white/15 shadow-lg bg-slate-800 mb-4 p-0.5">
                  <AvatarImage
                    src={employee.imageUrl ? employee.imageUrl : `/api/placeholder/160/160`}
                    alt={employee.name}
                    className="object-cover rounded-xl"
                  />
                  <AvatarFallback className="text-2xl font-bold bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-xl">
                    {employee.name?.split(" ").map((n) => n[0]).join("")}
                  </AvatarFallback>
                </Avatar>
                <h1 className="text-lg md:text-xl font-bold tracking-tight text-white leading-snug break-words">{employee.name}</h1>
                <p className="text-xs font-medium text-blue-300 mt-1">{employee.designation}</p>

                <span className={`mt-3 inline-flex items-center gap-1.5 font-semibold px-2.5 py-0.5 rounded-full text-[11px] uppercase tracking-wider ${employee.status === 'active' ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${employee.status === 'active' ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                  {employee.status === 'active' ? 'Active' : 'Inactive'}
                </span>

                <div className="w-full mt-6 rounded-xl border border-white/[0.08] bg-white/[0.04] p-3.5 space-y-3 text-left">
                  <div className="flex justify-between items-center gap-3 text-xs">
                    <span className="text-slate-400">Employee ID</span>
                    <span className="font-semibold text-white bg-white/10 px-2 py-0.5 rounded-md tabular-nums">{employee.employeeId}</span>
                  </div>
                  <div className="h-px bg-white/[0.06]" />
                  <div className="flex justify-between items-center gap-3 text-xs">
                    <span className="text-slate-400">Department</span>
                    <span className="font-medium text-slate-100 text-right">{employee.department || "—"}</span>
                  </div>
                  <div className="h-px bg-white/[0.06]" />
                  <div className="flex justify-between items-center gap-3 text-xs">
                    <span className="text-slate-400">Branch</span>
                    <span className="font-medium text-slate-100 text-right">{employee.branchName || "—"}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Main Content */}
            <div className="flex-1 min-w-0 flex flex-col bg-[#f8fafc] relative md:min-h-0">
              {/* Desktop close button */}
              <div className="hidden md:block absolute top-4 right-4 z-10">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onClose}
                  className="text-slate-500 hover:text-slate-900 hover:bg-white border border-transparent hover:border-slate-200 rounded-lg transition-colors"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="flex-1 md:min-h-0 md:overflow-y-auto">
                <div className="p-4 sm:p-6 md:p-7">
                  <Tabs defaultValue="profile" className="w-full">
                    <div className="mb-5 pr-10 overflow-x-auto no-scrollbar">
                      <TabsList className="inline-flex h-auto gap-1">
                        <TabsTrigger value="profile" className="shrink-0 whitespace-nowrap">
                          General Information
                        </TabsTrigger>
                        <TabsTrigger value="documents" className="shrink-0 whitespace-nowrap">
                          Documents
                        </TabsTrigger>
                        <TabsTrigger value="assets" className="shrink-0 whitespace-nowrap flex items-center gap-1.5">
                          Assets
                          {assetCount > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-black/10 rounded-full">
                              {assetCount}
                            </span>
                          )}
                        </TabsTrigger>
                      </TabsList>
                    </div>

                    <TabsContent value="profile" className="focus:outline-none space-y-4">
                      <Section title="Personal Details" icon={<User className="w-5 h-5 text-blue-500" />} colorClass="bg-blue-50 text-blue-600 border-blue-100">
                        <DetailItem label="Gender" value={employee.gender} />
                        <DetailItem label="Date of Birth" value={new Date(employee.dateOfBirth).toLocaleDateString("en-GB")} />
                        <DetailItem label="NIC Number" value={employee.nic} />
                        {renderCustomFieldsView("Personal Info")}
                      </Section>

                      <Section title="Contact Info" icon={<Phone className="w-5 h-5 text-emerald-500" />} colorClass="bg-emerald-50 text-emerald-600 border-emerald-100">
                        <DetailItem label="Email Address" value={employee.email} />
                        <DetailItem label="Phone Number" value={employee.phone} />
                        <DetailItem label="Residential Address" value={employee.address} className="col-span-1 md:col-span-2" />
                      </Section>

                      <Section title="Employment" icon={<Briefcase className="w-5 h-5 text-indigo-500" />} colorClass="bg-indigo-50 text-indigo-600 border-indigo-100">
                        <DetailItem label="Joined Date" value={new Date(employee.dateJoined).toLocaleDateString("en-GB")} />
                        <DetailItem label="Designation" value={employee.designation} />
                        <DetailItem label="Department" value={employee.department} />
                        <DetailItem label="Salary Type" value={employee.salary_type} />
                        <DetailItem label="EPF Status" value={Number(employee.epf_active) === 1 ? employee.epfNo || "Available" : "Non EPF"} />
                        <DetailItem label="Staff Category" value={
                          <div className="flex flex-wrap gap-2">
                            {(employee.employeeTypeNames && employee.employeeTypeNames.length > 0 ? employee.employeeTypeNames : [employee.employeeType || "N/A"]).map((type, idx) => (
                              <span key={idx} className="bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-md text-sm border border-indigo-100">{type}</span>
                            ))}
                          </div>
                        } />
                        {renderCustomFieldsView("Employment")}
                      </Section>

                      <Section title="Bank Details" icon={<CreditCard className="w-5 h-5 text-amber-500" />} colorClass="bg-amber-50 text-amber-600 border-amber-100">
                        <DetailItem label="Account Holder" value={employee.accountHolderName} />
                        <DetailItem label="Bank Name" value={employee.bankName} />
                        <DetailItem label="Bank Code" value={employee.bankCode} />
                        <DetailItem label="Account Number" value={employee.accountNumber} />
                        <DetailItem label="Branch Location" value={employee.bankLocation} />
                        {renderCustomFieldsView("Bank Details")}
                      </Section>

                      <Section title="Emergency Contact" icon={<Shield className="w-5 h-5 text-rose-500" />} colorClass="bg-rose-50 text-rose-600 border-rose-100">
                        <DetailItem label="Contact Name" value={employee.emergencyContactName} />
                        <DetailItem label="Relationship" value={employee.emergencyContactRelationship} />
                        <DetailItem label="Phone Number" value={employee.emergencyContactPhone} />
                      </Section>

                      {employee.status === 'inactive' && (
                        <div className="p-4 sm:p-6 bg-rose-50/50 border border-rose-100 rounded-xl space-y-4">
                          <h3 className="text-lg font-semibold text-rose-900 tracking-tight">Deactivation Info</h3>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-6">
                            <DetailItem label="Deactivated On" value={employee.deactivation_date} />
                            <DetailItem label="Reason" value={employee.deactivation_reason} />
                            <DetailItem label="Admin Note" value={employee.deactivation_note} className="col-span-1 md:col-span-2" />
                          </div>
                        </div>
                      )}
                    </TabsContent>

                    <TabsContent value="documents" className="focus:outline-none">
                      <div className="space-y-8 md:space-y-10">
                        {documentSections.map((section) => (
                          <div key={section.label}>
                            <h4 className="mb-4 md:mb-6 text-sm font-semibold text-slate-500 tracking-wide">{section.label}</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
                              {section.fields.map((field) => {
                                const doc = employee.documents.find(doc => doc.name === field);
                                const fileUrl = doc ? (doc.url || doc.path) : null;
                                return (
                                  <div key={field} className="flex flex-col items-start gap-3 p-4 bg-white border border-slate-200 rounded-xl hover:border-slate-300 transition-colors sm:flex-row sm:items-center sm:justify-between">
                                    <div className="flex items-center gap-3 min-w-0">
                                      <FileText className={`w-5 h-5 shrink-0 ${doc ? 'text-slate-700' : 'text-slate-300'}`} />
                                      <span className={`text-sm font-medium break-words ${doc ? 'text-slate-900' : 'text-slate-400'}`}>{field}</span>
                                    </div>
                                    {doc ? (
                                      <div className="flex items-center gap-4 shrink-0">
                                        <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700 hover:underline">
                                          <Eye size={16} /> View
                                        </a>
                                        <a href={fileUrl} download className="flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:text-indigo-700 hover:underline">
                                          <Download size={16} /> Download
                                        </a>
                                      </div>
                                    ) : (
                                      <span className="shrink-0 text-xs font-medium text-slate-400 bg-slate-100 px-2.5 py-1 rounded-md">Missing</span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                        {renderCustomFieldsView("Documents")}
                      </div>
                    </TabsContent>

                    <TabsContent value="assets" className="focus:outline-none">
                      <EmployeeAssets employeeId={employeeId} />
                    </TabsContent>
                  </Tabs>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

const Section = ({ title, icon, colorClass, children }) => (
  <div className="rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
    <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-slate-100">
      {icon && (
        <div className={`h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 ${colorClass}`}>
          {icon}
        </div>
      )}
      <h3 className="text-sm font-bold text-slate-900 tracking-tight">{title}</h3>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
      {children}
    </div>
  </div>
);

const DetailItem = ({ label, value, className = "" }) => (
  <div className={`flex flex-col gap-1 min-w-0 ${className}`}>
    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</span>
    <span className="text-[13.5px] text-slate-900 font-semibold break-words">
      {value || <span className="text-slate-300 italic font-normal">Not provided</span>}
    </span>
  </div>
);

export default ViewEmployee;
