import React, { useState, useEffect } from "react";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import axios from "api/axios";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import { Card, CardContent, CardHeader, CardTitle } from "components/ui/Card";
import { Label } from "components/ui/Label";
import { X, Eye, EyeOff } from "lucide-react";
import BranchMultiSelect from "components/BranchMultiSelect";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

// Email regex for validation
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CreateUser = ({ onClose }) => {
  const [showPassword, setShowPassword] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    role: "",
    status: "",
    branch_ids: [],
  });

  const [errors, setErrors] = useState({});

  const [roleOption, setRoleOption] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loadingRoles, setLoadingRoles] = useState(false);

  useEffect(() => {
    const fetchRoles = async () => {
      try {
        setLoadingRoles(true);
        const res = await axios.get("/create-users/roles");
        const data = Array.isArray(res.data) ? res.data : [];
        if (data.length > 0) {
          const formatted = data
            .filter((r) => {
              const rawName = typeof r === "string" ? r : r.name;
              return rawName && rawName.toLowerCase() !== "superadmin";
            })
            .map((r) => {
              const rawName = typeof r === "string" ? r : r.name;
              const label =
                rawName.toLowerCase() === "admin"
                  ? "Admin"
                  : rawName.charAt(0).toUpperCase() + rawName.slice(1);
              return { label, value: rawName };
            });
          setRoleOption(formatted);
        } else {
          setRoleOption([
            { label: "Admin", value: "admin" },
            { label: "Management", value: "Management" },
            { label: "DataEntry", value: "DataEntry" },
            { label: "HR", value: "HR" },
          ]);
        }
      } catch (err) {
        console.error("Failed to load roles from DB:", err);
        setRoleOption([
          { label: "Admin", value: "admin" },
          { label: "Management", value: "Management" },
          { label: "DataEntry", value: "DataEntry" },
          { label: "HR", value: "HR" },
        ]);
      } finally {
        setLoadingRoles(false);
      }
    };

    fetchRoles();
  }, []);

  useEffect(() => {
    axios.get("/branches").then((res) => setBranches(Array.isArray(res.data) ? res.data : [])).catch(() => toast.error("Failed to load branches"));
  }, []);

  const statusOption = [
    { label: "Active", value: "1" },
    { label: "Deactive", value: "0" },
  ];

  const updateFormData = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };


  const validate = () => {
    const newErrors = {};
    const requiredFields = ["name", "email", "password", "role", "status"];

    
    requiredFields.forEach((field) => {
      if (!formData[field] || formData[field].toString().trim() === "") {
        newErrors[field] = "This field is required";
      }
    });

    if (formData.email && !emailRegex.test(formData.email)) {
      newErrors.email = "Invalid email address";
    }

    if (formData.password) {
      const strongPass =
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{8,}$/;
      if (!strongPass.test(formData.password)) {
        newErrors.password =
          "Password must be at least 8 characters and include uppercase, lowercase, number, and symbol";
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

const handleSubmit = async () => {
  if (!validate()) return;

  try {
    const token = localStorage.getItem("authToken"); // Get JWT

    // 🚫 Don't hash password here, backend will handle hashing
    const payload = { ...formData };

    await axios.post("/create-users", payload, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    toast.success("User created successfully!", {
      onClose: onClose,
    });
  } catch (err) {
    console.error("Server error", err);
    toast.error("Server error");
  }
};

  const handleChange = (e) => {
    const { name, value } = e.target;
    updateFormData(name, value);
  };


  const renderInput = (
    label,
    name,
    type,
    placeholder,
    required = true,
    disabled = false
  ) => (
    <div className="relative">
      <label htmlFor={name} className="text-sm font-medium">
        {label}
        {required && <span className="text-red-600 ml-1">*</span>}
      </label>
      <Input
        type={name === "password" ? (showPassword ? "text" : "password") : type}
        name={name}
        placeholder={placeholder}
        value={formData[name] || ""}
        onChange={handleChange}
        required={required}
        disabled={disabled}
        className={`w-full pr-10 ${
          disabled ? "bg-gray-100 cursor-not-allowed" : ""
        }`}
      />
      {name === "password" && (
        <button
          type="button"
          onClick={() => setShowPassword(!showPassword)}
          className="absolute right-3 top-[38px] text-gray-600 hover:text-gray-900"
          tabIndex={-1}
        >
          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      )}
      {errors[name] && (
        <p className="text-xs text-red-600 mt-1">{errors[name]}</p>
      )}
    </div>
  );


  const renderSelect = (label, name, options, required = false) => (
    <div className="flex flex-col gap-2">
      <Label className="text-sm font-medium">
        {label} {required && <span className="text-red-600 ml-1">*</span>}
      </Label>
      <Select
        value={formData[name] || ""}
        onValueChange={(value) => updateFormData(name, value)}
      >
        <SelectTrigger>
          <SelectValue
            placeholder={
              name === "role" && loadingRoles
                ? "Loading roles..."
                : `Select ${label}`
            }
          />
        </SelectTrigger>
        <SelectContent>
          {options.map((option, idx) => (
            <SelectItem
              key={idx}
              value={typeof option === "string" ? option : option.value}
            >
              {typeof option === "string" ? option : option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {errors[name] && (
        <p className="text-xs text-red-600 mt-1">{errors[name]}</p>
      )}
    </div>
  );


  return (

    <div className="fixed w-full inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <Card className="max-w-6xl w-full max-h-[100vh] overflow-hidden">
        <ToastContainer position="top-right" autoClose={1000} />
        <CardHeader className="border-b">
          <div className="flex items-center justify-between">
            <CardTitle className="text-2xl font-bold">Create User</CardTitle>
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X className="h-8 w-8" />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-6 overflow-y-auto max-h-[60vh]">
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {renderInput("Name", "name", "text", "Enter name", true)}
              {renderInput(
                "Email",
                "email",
                "email",
                "Enter email address",
                true
              )}
              {renderInput(
                "Password",
                "password",
                "password",
                "Enter password",
                true
              )}
              {renderSelect("Role", "role", roleOption, true)}
              {renderSelect("Status", "status", statusOption, true)}
              <div className="flex flex-col gap-2">
                <Label className="text-sm font-medium">Branches</Label>
                <BranchMultiSelect branches={branches} value={formData.branch_ids || []} onChange={(branchIds) => updateFormData("branch_ids", branchIds)} />
              </div>
            </div>
          </div>
        </CardContent>

        <div className="border-t p-6 flex justify-between items-center">
          <div className="flex gap-3">
            <Button onClick={handleSubmit} className="flex items-center gap-2">
              Submit
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
};

export default CreateUser;
