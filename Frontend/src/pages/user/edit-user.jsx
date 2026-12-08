import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "components/ui/Card";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import axios from "api/axios";
import { toast } from "react-toastify";
import { Eye, EyeOff } from "lucide-react";
import BranchMultiSelect from "components/BranchMultiSelect";

const EditUser = ({ user, onClose }) => {
  const [formData, setFormData] = useState({});
  const [errors, setErrors] = useState({});
  const [roleOptions, setRoleOptions] = useState([]);
  const [branches, setBranches] = useState([]);

  useEffect(() => {
    const fetchRoles = async () => {
      try {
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
          setRoleOptions(formatted);
        } else {
          setRoleOptions([
            { label: "Admin", value: "admin" },
            { label: "Management", value: "Management" },
            { label: "DataEntry", value: "DataEntry" },
            { label: "HR", value: "HR" },
          ]);
        }
      } catch (err) {
        console.error("Failed to load roles from DB:", err);
        setRoleOptions([
          { label: "Admin", value: "admin" },
          { label: "Management", value: "Management" },
          { label: "DataEntry", value: "DataEntry" },
          { label: "HR", value: "HR" },
        ]);
      }
    };
    fetchRoles();
    axios.get("/branches").then((res) => setBranches(Array.isArray(res.data) ? res.data : [])).catch(() => toast.error("Failed to load branches"));
  }, []);

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || "",
        email: user.email || "",
        password: "",
        role: user.role || "",
        status: user.status ?? "",
        branch_ids: Array.isArray(user.branch_ids) ? user.branch_ids.filter((id) => id != null).map(Number) : [],
      });
    }
  }, [user]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  const [showPassword, setShowPassword] = useState(false);

  const renderInput = (
    label,
    name,
    type,
    placeholder,
    required = false,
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
        className={`w-full pr-10 ${disabled ? "bg-gray-100 cursor-not-allowed" : ""}`}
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

  const handleSubmit = async (e) => {
  e.preventDefault();
  if (!validate()) return;

  const updatedData = {
    name: formData.name || user.name || "",
    email: formData.email,
    role: formData.role,
    status: formData.status || user.status || "",
    branch_ids: formData.branch_ids || [],
  };

  // Only include password if user entered a new one
  if (formData.password && formData.password.trim() !== "") {
    updatedData.password = formData.password;
  }

  try {
    const token = localStorage.getItem("authToken"); // Get JWT

    await axios.put(
      `/user/${user.id}`,
      updatedData,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    toast.success("User updated successfully!");
    onClose();
  } catch (error) {
    console.error("Error updating user:", error);
    toast.error("Failed to update user.");
  }
};


  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const validate = () => {
    const newErrors = {};
    const requiredFields = ["name", "email", "role"];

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

  return (
    <form onSubmit={handleSubmit}>
      <Card className="w-full max-w-[700px] mx-auto">
        <CardHeader>
          <CardTitle>Edit User</CardTitle>
        </CardHeader>
        <CardContent className="p-6 overflow-y-auto max-h-[60vh]">
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {renderInput("Name", "name", "text", "Enter name", true, true)}
              {renderInput("Email", "email", "email", "Enter email", true)}
              {renderInput("Password", "password", "password", "Enter new password")}
              <div className="flex flex-col gap-2">
                <label htmlFor="role" className="text-sm font-medium text-gray-700">
                  Role <span className="text-red-600">*</span>
                </label>
                <select
                  id="role"
                  name="role"
                  value={formData.role || ""}
                  onChange={handleChange}
                  required
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="" disabled>
                    Select Role
                  </option>
                  {roleOptions.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                  {formData.role &&
                    !roleOptions.some(
                      (ro) => ro.value.toLowerCase() === formData.role.toLowerCase()
                    ) && (
                      <option value={formData.role}>
                        {formData.role}
                      </option>
                    )}
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium text-gray-700">Branches</label>
                <BranchMultiSelect branches={branches} value={formData.branch_ids || []} onChange={(branchIds) => setFormData({ ...formData, branch_ids: branchIds })} />
              </div>
            </div>
            <div className="flex justify-end mt-4 gap-2">
              <Button variant="outline" type="button" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit">Save Changes</Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </form>
  );
};

export default EditUser;
