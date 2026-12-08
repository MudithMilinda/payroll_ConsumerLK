import React, { useState, useEffect } from "react";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import axios from "api/axios";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "components/ui/Select";
import { Progress } from "components/ui/Progress";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle
} from "components/ui/Card";
import { Badge } from "components/ui/Badge";
import {
  X,
  Check,
  ChevronLeft,
  ChevronRight,
  User,
  Building,
  CreditCard,
  FileText,
  Star,
  AlertTriangle
} from "lucide-react";
import { Checkbox } from "components/ui/Checkbox";
import { RadioGroup, RadioGroupItem } from "components/ui/RadioGroup";
import { Label } from "components/ui/Label";
import { toast } from "react-toastify";

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneRegex = /^\d{7,15}$/;

const toLocalDateInput = (value) => {
  if (!value) return "";
  const date = (value instanceof Date) ? value : new Date(value);
  if (isNaN(date.getTime())) return "";
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const CreateEmployeeForm = ({ onClose, onEmployeeCreated, editEmployeeId }) => {
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState({
    title: "",
    firstName: "",
    lastName: "",
    nickname: "",
    nic: "",
    phone: "",
    whatsapp_number: "",
    gender: "",
    dateOfBirth: "",
    email: "",
    address: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    emergencyContactRelationship: "",
    image: null,
    employeeId: "",
    card_id: "",
    epfNo: "",
    branchId: "",
    departmentId: "",
    designationId: "",
    employeeTypeId: "",
    employeeTypeIds: [],
    paymentId: "",
    dateJoined: "",
    overtimesettings: [],
    accountHolderName: "",
    accountNumber: "",
    bankName: "",
    bankCode: "",
    bankLocation: "",
    documents: [],
    salary_type: "",         // Default to empty to force selection
    epfApplicable: "yes",     // Default EPF to Yes
    rating: 3                // Default rating to 3 stars
  });

  const [errors, setErrors] = useState({});
  const [employeeLimitInfo, setEmployeeLimitInfo] = useState(null);
  const [nicChecking, setNicChecking] = useState(false);
  const [nicCheckResult, setNicCheckResult] = useState(null);
  const [customFieldsConfig, setCustomFieldsConfig] = useState([]);
  const [options, setOptions] = useState({
    branches: [],
    departments: [],
    designations: [],
    employeeTypes: [],
    paymentMethods: [],
  });

  const steps = [
    { id: 1, title: "Personal Info", icon: User, description: "Basic personal details" },
    { id: 2, title: "Employment", icon: Building, description: "Job and company information" },
    { id: 3, title: "Bank Details", icon: CreditCard, description: "Banking information" },
    { id: 4, title: "Documents", icon: FileText, description: "Upload required documents" }
  ];

  const progress = (currentStep / steps.length) * 100;
  const isEditMode = !!editEmployeeId;
  const titleOptions = ["Mr.", "Mrs.", "Miss."];
  const genderOptions = [
    { label: "Male", value: "male" },
    { label: "Female", value: "female" }
  ];

  const relationshipOptions = [
    { value: "parent", label: "Parent" },
    { value: "spouse", label: "Spouse" },
    { value: "sibling", label: "Sibling" },
    { value: "friend", label: "Friend" },
    { value: "other", label: "Other" }
  ];

  useEffect(() => {
    async function fetchOptions(departmentId = "") {
      try {
        const url = departmentId
          ? `/employee/options?departmentId=${departmentId}`
          : `/employee/options`;

        const { data } = await axios.get(url);
        setOptions({
          branches: data.branches,
          departments: data.departments,
          designations: data.designations,
          employeeTypes: data.employeeTypes,
          paymentMethods: data.paymentMethods,
          overtimesettings: data.overtimesettings
        });
      } catch (error) {
        console.error("Error loading dropdown options:", error);
        toast.error("Failed to load dropdown options. Please try again.");
      }
    }


    async function fetchCustomFields() {
      try {
        const { data } = await axios.get('/custom-fields');
        setCustomFieldsConfig(data);
      } catch (error) {
        console.error("Error loading custom fields:", error);
      }
    }


    async function fetchEmployeeData() {
      if (isEditMode) {
        try {
          const { data } = await axios.get(`/employee/${editEmployeeId}`);
          setFormData({
            title: data.title || "",
            firstName: data.firstName || "",
            lastName: data.lastName || "",
            nickname: data.nickname || "",
            nic: data.nic || "",
            phone: data.phone || "",
            whatsapp_number: data.whatsapp_number || "",
            gender: data.gender ? data.gender.toLowerCase() : "",
            dateOfBirth: toLocalDateInput(data.dateOfBirth),
            email: data.email || "",
            address: data.address || "",
            emergencyContactName: data.emergencyContactName || "",
            emergencyContactPhone: data.emergencyContactPhone || "",
            emergencyContactRelationship: data.emergencyContactRelationship || "",
            image: null,
            employeeId: data.employeeId || "",
            card_id: data.card_id || "",
            epfNo: data.epfNo || "",
            branchId: data.branchId ? String(data.branchId) : "",
            departmentId: data.departmentId ? String(data.departmentId) : "",
            designationId: data.designationId ? String(data.designationId) : "",
            employeeTypeId: data.staffTypeId ? String(data.staffTypeId) : "",
            employeeTypeIds: Array.isArray(data.employeeTypeIds) && data.employeeTypeIds.length > 0
              ? data.employeeTypeIds.map((id) => String(id))
              : (data.staffTypeId ? [String(data.staffTypeId)] : []),

            paymentMethodId: data.paymentMethodId ? String(data.paymentMethodId) : "",
            dateJoined: toLocalDateInput(data.dateJoined),
            overtimesettings: data.overtimesettings || [],
            accountHolderName: data.accountHolderName || "",
            accountNumber: data.accountNumber || "",
            bankName: data.bankName || "",
            bankCode: data.bankCode || "",
            bankLocation: data.bankLocation || "",
            documents: data.documents || [],
            epfApplicable: data.epf_active === 1 ? "yes" : "no",
            epfApplicableMonth: data.epf_applicable_month || "",
            salary_type: data.salary_type || "Monthly",  // Load salary_type from backend
            rating: data.rating !== undefined ? Number(data.rating) : 3,
            custom_fields: data.custom_fields || []
          });

          if (data.departmentId) {
            fetchOptions(data.departmentId);
          }
        } catch (error) {
          console.error("Error loading employee data:", error);
          toast.error("Failed to load employee data. Please try again.");
        }
      } else {
        fetchOptions();
      }
    }

    async function fetchLimit() {
      if (isEditMode) return;
      try {
        const token = localStorage.getItem("authToken");
        const res = await axios.get("/company/employee-count-limit", {
          headers: { Authorization: `Bearer ${token}` },
        });
        setEmployeeLimitInfo(res.data);
      } catch (err) {
        console.warn("Could not fetch employee limit:", err.message);
      }
    }

    fetchOptions();
    fetchCustomFields();
    fetchEmployeeData();
    fetchLimit();
  }, [editEmployeeId, isEditMode]);

  // --- Real-time NIC duplicate check (debounced) ---
  useEffect(() => {
    const nic = formData.nic?.trim();

    if (!nic || nic.length < 5) {
      setNicCheckResult(null);
      setNicChecking(false);
      return;
    }

    setNicChecking(true);
    const timer = setTimeout(async () => {
      try {
        const excludeParam = isEditMode ? `?excludeId=${editEmployeeId}` : "";
        const { data } = await axios.get(
          `/employee/check-nic/${encodeURIComponent(nic)}${excludeParam}`
        );
        setNicCheckResult(data);
      } catch (error) {
        console.error("Error checking NIC:", error);
        setNicCheckResult(null);
      } finally {
        setNicChecking(false);
      }
    }, 500); // 500ms debounce after the user stops typing

    return () => clearTimeout(timer);
  }, [formData.nic, isEditMode, editEmployeeId]);

  const updateFormData = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));

    if (field === "departmentId") {
      setFormData((prev) => ({ ...prev, overtimesettings: [] }));
      if (value) {
        axios
          .get(`/employee/options?departmentId=${value}`)
          .then(({ data }) => {
            setOptions((prev) => ({ ...prev, overtimesettings: data.overtimesettings }));
          })
          .catch((err) => {
            console.error("Error fetching overtime settings:", err);
            setOptions((prev) => ({ ...prev, overtimesettings: [] }));
          });
      } else {
        setOptions((prev) => ({ ...prev, overtimesettings: [] }));
      }
    }
  };

  const handleOvertimeChange = (value, checked) => {
    setFormData(prev => ({
      ...prev,
      overtimesettings: checked
        ? [...prev.overtimesettings, value]
        : prev.overtimesettings.filter(item => item !== value)
    }));
  };

  const formatOvertimeLabel = (option) => {
    const dayType = option.dayType || "normal";
    const overtimeType = option.overtimeType || option.name || "Overtime";

    if (dayType === "holiday") {
      return `Holiday${option.holidayTypeName ? ` (${option.holidayTypeName})` : ""} - ${overtimeType}`;
    }

    const dayLabel = dayType.charAt(0).toUpperCase() + dayType.slice(1);
    return `${dayLabel} - ${overtimeType}`;
  };

  const handleFileChange = (field, file, documentName) => {
    if (field === "image") {
      setFormData(prev => ({ ...prev, image: file }));
    } else {
      setFormData(prev => ({
        ...prev,
        documents: file ? [...prev.documents, { name: documentName, file }] : prev.documents
      }));
    }
  };

  const handleCustomFieldChange = (fieldId, value) => {
    setFormData(prev => {
      const existing = prev.custom_fields || [];
      const fieldIndex = existing.findIndex(cf => cf.id === fieldId);
      if (fieldIndex > -1) {
        const updated = [...existing];
        updated[fieldIndex].value = value;
        return { ...prev, custom_fields: updated };
      } else {
        return { ...prev, custom_fields: [...existing, { id: fieldId, value }] };
      }
    });
  };

  const validate = () => {
    const newErrors = {};

    if (currentStep === 1) {
      // Step 1: Personal Info validation
      const requiredFieldsStep1 = [
        "title", "firstName", "lastName", "nic", "phone", "gender",
        "dateOfBirth", "address",
        "emergencyContactName", "emergencyContactPhone"
        // , "emergencyContactRelationship"
      ];

      requiredFieldsStep1.forEach(field => {
        if (!formData[field] || formData[field].toString().trim() === "") {
          newErrors[field] = "This field is required";
        }
      });

      if (formData.email && !emailRegex.test(formData.email)) {
        newErrors.email = "Invalid email address";
      }

      if (formData.phone && !phoneRegex.test(formData.phone)) {
        newErrors.phone = "Invalid phone number";
      }

      if (formData.whatsapp_number && !/^\+?\d{7,15}$/.test(formData.whatsapp_number.trim())) {
        newErrors.whatsapp_number = "Enter 7 to 15 digits, optionally starting with +";
      }

      if (formData.emergencyContactPhone && !phoneRegex.test(formData.emergencyContactPhone)) {
        newErrors.emergencyContactPhone = "Invalid emergency contact number";
      }

      if (formData.dateOfBirth) {
        const dob = new Date(formData.dateOfBirth);
        const today = new Date();
        if (dob > today) {
          newErrors.dateOfBirth = "Date of birth cannot be in the future";
        }
      }

      // Block moving on / submitting if this NIC belongs to an active employee
      if (nicCheckResult?.exists && nicCheckResult.status === "active") {
        newErrors.nic = `This NIC already belongs to an active employee (${nicCheckResult.name}).`;
      }
    }

    else if (currentStep === 2) {
      // Step 2: Employment Info
      const requiredFieldsStep2 = [
        "employeeId",
        "branchId",
        "departmentId",
        "designationId",
        "employeeTypeIds",
        "dateJoined",
        "paymentMethodId", // <-- make sure this matches your formData key
        "salary_type"
      ];

      requiredFieldsStep2.forEach(field => {
        if (!formData[field] || formData[field].toString().trim() === "") {
          newErrors[field] = "This field is required";
        }
      });

      // Conditional EPF
      if (formData.epfApplicable === "yes") {
        if (!formData.epfNo || formData.epfNo.trim() === "") {
          newErrors.epfNo = "EPF number is required if EPF is applicable";
        }
        if (!formData.epfApplicableMonth || formData.epfApplicableMonth.trim() === "") {
          newErrors.epfApplicableMonth = "EPF applicable month is required";
        }
      }

      if (formData.dateJoined) {
        const joinDate = new Date(formData.dateJoined);
        const today = new Date();
        if (joinDate > today) {
          newErrors.dateJoined = "Join date cannot be in the future";
        }
      }
    }

    // else if (currentStep === 3) {
    //   // Step 3: Bank Details validation (if required)
    //   const requiredFieldsStep3 = ["accountHolderName", "accountNumber", "bankName", "bankCode", "bankLocation"];
    //   requiredFieldsStep3.forEach(field => {
    //     if (!formData[field] || formData[field].toString().trim() === "") {
    //       newErrors[field] = "This field is required";
    //     }
    //   });
    // }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };


  const handleNext = () => {
    if (validate()) {
      if (currentStep < steps.length) {
        setCurrentStep(currentStep + 1);
        setErrors({});
      }
    }
  };

  const handlePrevious = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
      setErrors({});
    }
  };


  const handleSubmit = async () => {
    if (!isEditMode && employeeLimitInfo?.limitReached) {
      toast.error(
        `⚠️ Employee limit of ${employeeLimitInfo.limit} reached (current: ${employeeLimitInfo.current}). To add more employees, please contact Softvision IT Group (Pvt) Ltd - 011 2670833.`,
        { autoClose: 8000 }
      );
      return;
    }
    if (!validate()) return;


    try {
      const response = await submitFormToBackend(formData);
      toast.success(isEditMode ? "Employee updated successfully" : "Employee created successfully");
      onEmployeeCreated();
      onClose();
    } catch (error) {
      console.error("Error submitting form:", error);
      const errData = error.response?.data;
      if (error.response?.status === 403 && errData?.error === "employee_limit_reached") {
        toast.error(
          `⚠️ Employee limit of ${errData.limit} reached (current: ${errData.current}). To add more employees, please contact Softvision IT Group Pvt Ltd.`,
          { autoClose: 8000 }
        );
      } else {
        toast.error(errData?.message || errData?.error || "Error submitting form. Please try again.");
      }
    }
  };


  // async function submitFormToBackend(data) {
  //   const form = new FormData();

  //   for (const key in data) {
  //     if (key === "image" && data[key]) {
  //       if (data[key] instanceof File) {
  //         form.append("image", data[key], data[key].name);
  //       }
  //     } else if (key === "overtimesettings" && Array.isArray(data[key])) {
  //       form.append("overtimesettings", JSON.stringify(data[key]));
  //     } else if (key === "documents" && Array.isArray(data[key])) {
  //       const newDocuments = data.documents.filter(doc => doc.file instanceof File);
  //       newDocuments.forEach((doc) => {
  //         form.append("files", doc.file, doc.file.name);
  //       });
  //       form.append("documentNames", JSON.stringify(newDocuments.map((doc) => doc.name)));
  //     } else if (data[key] !== undefined && data[key] !== null && key !== "documents") {
  //       form.append(key, data[key]);
  //     }
  //   }

  //   const url = isEditMode ? `/employee/${editEmployeeId}` : "/employee";
  //   const method = isEditMode ? "put" : "post";

  //   return axios({
  //     method,
  //     url,
  //     data: form,
  //     headers: { "Content-Type": "multipart/form-data" }
  //   });
  // }
  async function submitFormToBackend(data) {
    const form = new FormData();

    // ✅ Convert EPF to 1 or 0 for backend
    const epfActiveValue = data.epfApplicable === "yes" ? 1 : 0;
    form.append("epf_active", epfActiveValue);

    for (const key in data) {
      if (key === "epfApplicable") continue; // Skip frontend-only field

      if (key === "image" && data[key]) {
        // Append new profile image if uploaded
        if (data[key] instanceof File) {
          form.append("image", data[key], data[key].name);
        }
      }
      else if (key === "overtimesettings" && Array.isArray(data[key])) {
        // Convert array to JSON string
        form.append("overtimesettings", JSON.stringify(data[key]));
      }
      else if (key === "custom_fields" && Array.isArray(data[key])) {
        let fileIndex = 0;
        const processedCustomFields = data[key].map(cf => {
          if (cf.value instanceof File) {
            form.append("customFieldFiles", cf.value, cf.value.name);
            return { 
              ...cf, 
              value: { 
                isFile: true, 
                fileIndex: fileIndex++, 
                originalName: cf.value.name 
              } 
            };
          }
          return cf;
        });
        form.append("custom_fields", JSON.stringify(processedCustomFields));
      }
      else if (key === "documents" && Array.isArray(data[key])) {
        // Handle new files
        const newFiles = data[key].filter(doc => doc.file instanceof File);
        newFiles.forEach((doc) => {
          form.append("files", doc.file, doc.file.name);
        });

        // Include existing document names so they are not lost
        const existingDocs = data[key].filter(doc => !doc.file);
        form.append(
          "documentNames",
          JSON.stringify([...existingDocs.map(doc => doc.name), ...newFiles.map(doc => doc.name)])
        );
      }
      else if (data[key] !== undefined && data[key] !== null && key !== "documents") {
        // All other fields
        if (key === "employeeTypeIds" && Array.isArray(data[key])) {
          form.append("employeeTypeIds", JSON.stringify(data[key]));
          const primaryTypeId = data[key][0] || data.employeeTypeId || "";
          if (primaryTypeId) {
            form.append("employeeTypeId", primaryTypeId);
          }
          continue;
        }

        let appendKey = key;
        if (key === "employeeTypeId") appendKey = "staffTypeId";
        else if (key === "epfApplicableMonth") appendKey = "epf_applicable_month";

        form.append(appendKey, data[key]);
      }
    }

    const url = isEditMode ? `/employee/${editEmployeeId}` : "/employee";
    const method = isEditMode ? "put" : "post";

    return axios({
      method,
      url,
      data: form,
      headers: { "Content-Type": "multipart/form-data" }
    });
  }


  const renderInput = (label, name, type = "text", placeholder = "", extraProps = {}, required = false) => (
    <div className="flex flex-col gap-2">
      <Label className="text-sm font-medium">
        {label} {required && <span className="text-red-500">*</span>}
      </Label>
      <Input
        type={type}
        placeholder={placeholder}
        value={formData[name] || ""}
        onChange={(e) => updateFormData(name, e.target.value)}
        className={errors[name] ? "border-red-500" : ""}
        disabled={false}
        {...extraProps}
      />
      {errors[name] && (
        <p className="mt-1 text-xs text-red-600">{errors[name]}</p>
      )}
    </div>
  );

  const renderSelect = (label, name, options, displayField = "name", valueField = "id", required = false) => (
    <div className="flex flex-col gap-2">
      <Label className="text-sm font-medium">
        {label} {required && <span className="text-red-500">*</span>}
      </Label>
      <Select
        value={formData[name] || ""}
        onValueChange={(value) => updateFormData(name, value)}
        className={errors[name] ? "border-red-500" : ""}
      >
        <SelectTrigger>
          <SelectValue placeholder={`Select ${label}`} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option[valueField]} value={option[valueField].toString()}>
              {option[displayField]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {errors[name] && (
        <p className="mt-1 text-xs text-red-600">{errors[name]}</p>
      )}
    </div>
  );

  const renderEmployeeTypeMultiSelect = (label, name, optionsList, required = false) => (
    <div className="flex flex-col gap-2">
      <Label className="text-sm font-medium">
        {label} {required && <span className="text-red-500">*</span>}
      </Label>
      <div className="space-y-2 overflow-y-auto max-h-40 border rounded-md p-3">
        {optionsList.length > 0 ? (
          optionsList.map((option) => (
            <div key={option.id} className="flex items-center space-x-2">
              <Checkbox
                id={`employeeType-${option.id}`}
                checked={formData[name].includes(String(option.id))}
                onCheckedChange={(checked) => {
                  setFormData((prev) => ({
                    ...prev,
                    [name]: checked
                      ? [...prev[name], String(option.id)]
                      : prev[name].filter((id) => id !== String(option.id))
                  }));
                }}
              />
              <Label htmlFor={`employeeType-${option.id}`} className="text-sm">
                {option.name}
              </Label>
            </div>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">No employee types available.</p>
        )}
      </div>
      {errors[name] && (
        <p className="mt-1 text-xs text-red-600">{errors[name]}</p>
      )}
    </div>
  );

  const renderFileInput = (label, name, accept = ".pdf,.doc,.docx,.jpg,.jpeg,.png") => {
    let existingUrl = null;
    
    if (name !== "image") {
      const existingDoc = formData.documents?.find(doc => doc.name === label);
      if (existingDoc) {
        if (typeof existingDoc === 'string' && existingDoc.startsWith('http')) {
           existingUrl = existingDoc;
        } else if (existingDoc.url) {
           existingUrl = existingDoc.url;
        } else if (existingDoc.path) {
           existingUrl = existingDoc.path;
        }
      }
    }

    return (
      <div className="flex flex-col gap-1">
        <Label className="text-sm font-medium">{label}</Label>
        <Input
          type="file"
          onChange={(e) => handleFileChange(name, e.target.files?.[0] || null, label)}
          accept={accept}
          className="text-sm"
        />
        {existingUrl && (
          <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
            Current document: 
            <a href={existingUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline font-medium">
              View
            </a>
          </div>
        )}
      </div>
    );
  };

  const renderNicInput = () => (
    <div className="flex flex-col gap-2">
      <Label className="text-sm font-medium">
        NIC <span className="text-red-500">*</span>
      </Label>
      <div className="relative">
        <Input
          type="text"
          placeholder="Enter NIC number"
          value={formData.nic || ""}
          onChange={(e) => updateFormData("nic", e.target.value)}
          className={errors.nic ? "border-red-500 pr-10" : "pr-10"}
          required
        />
        {nicChecking && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
            <span className="w-4 h-4 rounded-full border-2 border-slate-300 border-t-indigo-600 animate-spin"></span>
          </div>
        )}
        {!nicChecking && nicCheckResult && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
            {nicCheckResult.exists ? (
              <X className="w-4 h-4 text-red-500" />
            ) : (
              <Check className="w-4 h-4 text-emerald-500" />
            )}
          </div>
        )}
      </div>
      {errors.nic && <p className="mt-1 text-xs text-red-600">{errors.nic}</p>}
      {!nicChecking && nicCheckResult?.exists && (
        <p className="mt-1 text-xs text-red-600">
          This NIC belongs to {nicCheckResult.name} ({nicCheckResult.status}).
        </p>
      )}
      {!nicChecking && nicCheckResult && !nicCheckResult.exists && (
        <p className="mt-1 text-xs text-emerald-600">
          NIC is available.
        </p>
      )}
    </div>
  );

  const renderCustomFields = (tabName) => {
    const fields = customFieldsConfig.filter(f => f.tab_assignment === tabName);
    if (!fields || fields.length === 0) return null;

    return fields.map((field) => {
      const existingValue = formData.custom_fields?.find(cf => cf.id === field.id)?.value || "";
      const errorMsg = errors[`custom_${field.id}`];

      return (
        <div key={field.id} className="flex flex-col gap-2">
          <Label className="text-sm font-medium">
            {field.field_name} {field.is_required ? <span className="text-red-500">*</span> : ""}
          </Label>
          
          {field.field_type === 'text' && (
            <Input
              type="text"
              value={existingValue}
              onChange={(e) => handleCustomFieldChange(field.id, e.target.value)}
              className={errorMsg ? "border-red-500" : ""}
            />
          )}

          {field.field_type === 'number' && (
            <Input
              type="number"
              value={existingValue}
              onChange={(e) => handleCustomFieldChange(field.id, e.target.value)}
              className={errorMsg ? "border-red-500" : ""}
            />
          )}

          {field.field_type === 'date' && (
            <Input
              type="date"
              value={existingValue}
              onChange={(e) => handleCustomFieldChange(field.id, e.target.value)}
              className={errorMsg ? "border-red-500" : ""}
            />
          )}

          {field.field_type === 'dropdown' && (
            <Select
              value={existingValue}
              onValueChange={(val) => handleCustomFieldChange(field.id, val)}
            >
              <SelectTrigger className={errorMsg ? "border-red-500" : ""}>
                <SelectValue placeholder={`Select ${field.field_name}`} />
              </SelectTrigger>
              <SelectContent>
                {Array.isArray(field.options) && field.options.map((opt, i) => (
                  <SelectItem key={i} value={opt}>{opt}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {field.field_type === 'checkbox' && (() => {
            const isChecked = existingValue === "1" || existingValue === 1 || existingValue === true || existingValue === "true" || existingValue === "Yes" || existingValue === "yes";
            return (
              <div className="flex items-center gap-2.5 mt-2">
                <Checkbox
                  id={`custom_field_${field.id}`}
                  checked={isChecked}
                  onCheckedChange={(checked) => handleCustomFieldChange(field.id, checked ? "1" : "0")}
                />
                <label
                  htmlFor={`custom_field_${field.id}`}
                  className={`text-xs font-semibold cursor-pointer px-2.5 py-0.5 rounded border transition-colors ${
                    isChecked
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-100 text-slate-600 border-slate-200"
                  }`}
                >
                  {isChecked ? "Yes" : "No"}
                </label>
              </div>
            );
          })()}

          {field.field_type === 'file' && (
            <div className="flex flex-col gap-1">
              <Input
                type="file"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleCustomFieldChange(field.id, file);
                }}
                className={errorMsg ? "border-red-500 text-sm" : "text-sm"}
              />
              {(() => {
                if (!existingValue) return null;
                
                // If it's a newly selected local File object
                if (existingValue instanceof File) {
                  return <div className="text-xs text-slate-500 mt-1">Selected file: <span className="font-medium text-slate-700">{existingValue.name}</span></div>;
                }
                
                // If it's an uploaded file from the database
                let fileUrl = null;
                let fileName = "View File";
                
                if (typeof existingValue === 'string') {
                  if (existingValue.startsWith('http')) {
                    fileUrl = existingValue;
                  } else if (existingValue.startsWith('{')) {
                    try {
                      const parsed = JSON.parse(existingValue);
                      fileUrl = parsed.url || parsed.path || null;
                      if (parsed.name) fileName = parsed.name;
                    } catch(e) {}
                  }
                } else if (typeof existingValue === 'object') {
                  fileUrl = existingValue.url || existingValue.path || null;
                  if (existingValue.name) fileName = existingValue.name;
                }
                
                if (fileUrl) {
                  return (
                    <div className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                      Current file: 
                      <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline font-medium">
                        {fileName}
                      </a>
                    </div>
                  );
                }
                
                return null;
              })()}
            </div>
          )}

          {errorMsg && <p className="mt-1 text-xs text-red-600">{errorMsg}</p>}
        </div>
      );
    });
  };

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {renderSelect("Title", "title", titleOptions.map(t => ({ id: t, name: t })), "name", "id", true)}
              {renderInput("First Name", "firstName", "text", "Enter first name", {}, true)}
              {renderInput("Last Name", "lastName", "text", "Enter last name", {}, true)}
              {renderInput("Nickname", "nickname", "text", "Name to display throughout the system")}
              {renderNicInput()}
              {renderInput("Phone", "phone", "tel", "Enter mobile number", {}, true)}
              {renderInput("WhatsApp Number", "whatsapp_number", "tel", "e.g. +94771234567")}
              <div className="flex flex-col gap-2">
                <Label className="text-sm font-medium">Gender <span className="text-red-500">*</span></Label>
                <RadioGroup
                  value={formData.gender}
                  onValueChange={(value) => updateFormData("gender", value)}
                  className="flex flex-col gap-4 sm:flex-row"
                >
                  {genderOptions.map((option) => (
                    <div key={option.value} className="flex items-center space-x-2">
                      <RadioGroupItem value={option.value} id={option.value} />
                      <Label htmlFor={option.value}>{option.label}</Label>
                    </div>
                  ))}
                </RadioGroup>
                {errors.gender && <p className="mt-1 text-xs text-red-600">{errors.gender}</p>}
              </div>
              {renderInput(
                "Date of Birth",
                "dateOfBirth",
                "date",
                "",
                { max: toLocalDateInput(new Date(new Date().setFullYear(new Date().getFullYear() - 18))) },
                true
              )}
              {renderInput("Email", "email", "email", "Enter email address", {}, false)}
              {renderInput("Address", "address", "text", "Enter full address", {}, true)}
              {renderInput("Emergency Contact Name", "emergencyContactName", "text", "Enter emergency contact name", {}, true)}
              {renderInput("Emergency Contact Phone", "emergencyContactPhone", "tel", "Enter emergency contact phone", {}, true)}
              {renderSelect("Emergency Contact Relationship", "emergencyContactRelationship", relationshipOptions.map(r => ({ id: r.value, name: r.label })), "name", "id", false)}
              {renderCustomFields("Personal Info")}
            </div>
            {renderFileInput("Profile Image", "image", "image/jpeg,image/jpg,image/png")}
            {errors.image && <p className="mt-1 text-xs text-red-600">{errors.image}</p>}
          </div>
        );

      case 2:
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">

              {renderInput("Employee ID", "employeeId", "text", "Employee ID", {}, true)}
              {renderInput("Card ID (Biometric)", "card_id", "text", "Optional Fingerprint Device ID", {}, false)}
              {/* ✅ PUT EPF APPLICABLE HERE */}
              <div className="flex flex-col gap-2">
                <Label className="text-sm font-medium">EPF Applicable</Label>
                <RadioGroup
                  value={formData.epfApplicable}
                  onValueChange={(value) => {
                    updateFormData("epfApplicable", value);

                    if (value === "no") {
                      updateFormData("epfNo", "");
                      updateFormData("epfApplicableMonth", "");
                    }
                  }}
                  className="flex gap-6"
                >
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="yes" id="epfYes" />
                    <Label htmlFor="epfYes">Yes</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="no" id="epfNoOption" />
                    <Label htmlFor="epfNoOption">No</Label>
                  </div>
                </RadioGroup>
              </div>

              {/* ✅ Show EPF No and Applicable Month only if applicable */}
              {formData.epfApplicable === "yes" && (
                <>
                  {renderInput("EPF No", "epfNo", "text", "Enter EPF number", {}, true)}
                  {renderInput("EPF Applicable From", "epfApplicableMonth", "month", "", {}, true)}
                </>
              )}

              {/* Salary Type Field */}
              <div className="flex flex-col gap-2">
                <Label className="text-sm font-medium">Salary Type <span className="text-red-500">*</span></Label>
                <Select
                  value={formData.salary_type || "Monthly"}
                  onValueChange={(value) => updateFormData("salary_type", value)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select salary type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Monthly">Monthly</SelectItem>
                    <SelectItem value="Daily">Daily</SelectItem>
                    <SelectItem value="Shift">Shift</SelectItem>
                    <SelectItem value="Hourly">Hourly</SelectItem>
                    <SelectItem value="Hybrid">Hybrid</SelectItem>
                  </SelectContent>
                </Select>
                {errors.salary_type && (
                  <p className="mt-1 text-xs text-red-600">{errors.salary_type}</p>
                )}
              </div>

              {renderSelect("Branch", "branchId", options.branches, "name", "id", true)}
              {renderSelect("Department", "departmentId", options.departments, "name", "id", true)}
              {renderSelect("Designation", "designationId", options.designations, "name", "id", true)}
              {renderEmployeeTypeMultiSelect("Staff Types", "employeeTypeIds", options.employeeTypes, true)}
              {renderSelect("Payment Method", "paymentMethodId", options.paymentMethods, "name", "id", true)}
              {renderInput(
                "Date Joined",
                "dateJoined",
                "date",
                "",
                { max: toLocalDateInput(new Date()) },
                true
              )}
              <div className="flex flex-col gap-2">
                <Label className="text-sm font-medium">Overtime Settings</Label>
                <div className="space-y-2 overflow-y-auto max-h-40">
                  {options.overtimesettings.length > 0 ? (
                    options.overtimesettings.map((option) => (
                      <div key={option.id} className="flex items-center space-x-2">
                        <Checkbox
                          id={option.id}
                          checked={formData.overtimesettings.includes(option.id)}
                          onCheckedChange={(checked) => handleOvertimeChange(option.id, checked)}
                        />
                        <Label htmlFor={option.id} className="text-sm">
                          {formatOvertimeLabel(option)}
                        </Label>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No overtime settings available for this department.
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Label className="text-sm font-medium">Performance / Experience Rating</Label>
                <div className="flex gap-1.5 mt-1">
                  {[1, 2, 3, 4, 5].map((starValue) => (
                    <button
                      key={starValue}
                      type="button"
                      onClick={() => updateFormData("rating", starValue)}
                      className="focus:outline-none transition-transform hover:scale-110"
                    >
                      <Star
                        className={`w-6 h-6 ${formData.rating >= starValue
                          ? "fill-amber-400 text-amber-400"
                          : "text-slate-300"
                          }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              {renderCustomFields("Employment")}
            </div>
          </div>
        );

      case 3:
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {renderInput("Account Holder Name", "accountHolderName", "text", "Full name on account")}
              {renderInput("Account Number", "accountNumber", "text", "Bank account number")}
              {renderInput("Bank Name", "bankName", "text", "Name of the bank")}
              {renderInput("Bank Code", "bankCode", "text", "Bank/branch code")}
              {renderInput("Bank Location", "bankLocation", "text", "Bank branch location")}
              {renderCustomFields("Bank Details")}
            </div>
          </div>
        );

      case 4:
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

        return (
          <div className="space-y-6">
            {documentSections.map((section, idx) => (
              <div key={idx} className="space-y-4">
                <h4 className="text-sm italic font-medium text-muted-foreground">
                  {section.label}
                </h4>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {section.fields.map((field) => (
                    <div key={field} className="flex flex-col gap-2">
                      {renderFileInput(field, `document_${field.replace(/\s+/g, "_").toLowerCase()}`)}
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {renderCustomFields("Documents")}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 sm:p-6">
      <Card className="w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <CardHeader className="p-4 border-b sm:p-6">
          <div className="flex items-center justify-between">
            <CardTitle className="text-xl font-bold sm:text-2xl">
              {isEditMode ? "Edit Employee" : "Create Employee"}
            </CardTitle>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close form">
              <X className="w-6 h-6" />
            </Button>
          </div>

          {!isEditMode && employeeLimitInfo?.limitReached && (
            <div className="flex items-start gap-3 p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-bold text-amber-800">
                  Employee limit reached ({employeeLimitInfo.current} / {employeeLimitInfo.limit})
                </p>
                <p className="mt-0.5 text-amber-700">
                  You cannot add new employees because the maximum limit has been reached. To increase your employee limit, please contact Softvision IT Group (Pvt) Ltd - 011 2670833.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-4">
            <Progress value={progress} className="h-2" />
            <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
              {steps.map((step) => (
                <span
                  key={step.id}
                  className={`flex-1 text-center sm:text-left ${currentStep >= step.id ? "text-primary font-medium" : ""
                    }`}
                >
                  Step {step.id}: {step.title}
                </span>
              ))}
            </div>

            <div className="items-center justify-between hidden mt-4 sm:flex">
              {steps.map((step, index) => {
                const Icon = step.icon;
                const isActive = currentStep === step.id;
                const isCompleted = currentStep > step.id;

                return (
                  <div key={step.id} className="flex flex-col items-center flex-1">
                    <div
                      className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center border-2 transition-colors ${isCompleted
                        ? "bg-blue-500 border-blue-500 text-primary-foreground"
                        : isActive
                          ? "border-blue-500 text-primary bg-primary/10"
                          : "border-muted-foreground/20 text-muted-foreground"
                        }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="mt-2 text-center">
                      <p className={`text-xs sm:text-sm font-medium ${isActive ? "text-primary" : "text-muted-foreground"}`}>
                        {step.title}
                      </p>
                      <p className="hidden text-xs text-muted-foreground sm:block">{step.description}</p>
                    </div>
                    {index < steps.length - 1 && (
                      <div
                        className={`h-0.5 w-full mt-4 sm:mt-6 -ml-6 ${isCompleted ? "bg-blue-500" : "bg-muted-foreground/20"
                          }`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 overflow-y-auto sm:p-6">
          <div className="mb-6">
            <h3 className="pb-2 text-lg font-semibold border-b sm:text-xl text-primary">
              {steps[currentStep - 1].title}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {steps[currentStep - 1].description}
            </p>
          </div>
          {renderStep()}
        </CardContent>

        <div className="flex flex-col items-center justify-between gap-4 p-4 border-t sm:p-6 sm:flex-row">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-sm">
              Step {currentStep} of {steps.length}
            </Badge>
          </div>

          <div className="flex w-full gap-3 sm:w-auto">
            <Button
              variant="outline"
              onClick={handlePrevious}
              disabled={currentStep === 1}
              className="flex items-center flex-1 gap-2 sm:flex-none"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </Button>

            {currentStep === steps.length ? (
              <Button
                onClick={handleSubmit}
                disabled={!isEditMode && employeeLimitInfo?.limitReached}
                className={`flex items-center flex-1 gap-2 sm:flex-none ${
                  !isEditMode && employeeLimitInfo?.limitReached
                    ? "bg-slate-400 cursor-not-allowed opacity-70"
                    : ""
                }`}
              >
                {isEditMode ? "Update Employee" : "Submit Employee"}
              </Button>
            ) : (
              <Button onClick={handleNext} className="flex items-center flex-1 gap-2 sm:flex-none">
                Next
                <ChevronRight className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
};

export default CreateEmployeeForm;
