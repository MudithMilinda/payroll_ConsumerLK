import React, { useState, useEffect } from "react";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import axios from "api/axios";

import { Label } from "components/ui/Label";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { X } from "lucide-react";

const ChangeDateLeave = ({ leave, onSuccess, onClose }) => {
 

  const [formData, setFormData] = useState({

    start_date: "",
    end_date: "",
    total_days: "",
   
  });

  const [errors, setErrors] = useState({});

  const formatDate = (date) => {
    if (!date) return "";
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
  };

 

  useEffect(() => {
    if ( leave && leave.employee_id) {
      setFormData({

        start_date: formatDate(leave.start_date),
        end_date: formatDate(leave.end_date),
        total_days: leave.total_days?.toString() || "",
   
      });
      
    }
  }, [ leave]);




  const handleSelectChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    const updatedForm = { ...formData, [name]: value };

    if (
      (name === "start_date" || name === "end_date") &&
      updatedForm.start_date &&
      updatedForm.end_date
    ) {
      const start = new Date(updatedForm.start_date);
      const end = new Date(updatedForm.end_date);
      updatedForm.total_days =
        end >= start
          ? (Math.floor((end - start) / (1000 * 60 * 60 * 24)) + 1).toString()
          : "0";
    }

    setFormData(updatedForm);
  };

  const validate = () => {
    const newErrors = {};
   
    if (!formData.start_date) newErrors.start_date = "Start date is required";
    if (!formData.end_date) newErrors.end_date = "End date is required";



    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

 const [loading, setLoading] = useState(false);

 const handleSubmit = async (e) => {
   e.preventDefault();
   if (!validate()) return;

   setLoading(true);
   try {
     const token = localStorage.getItem("authToken");
     await axios.put(
       `/leave/change-date/${leave.id}`,
       formData,
       {
         headers: {
           Authorization: `Bearer ${token}`,
         },
       }
     );
     toast.success("Leave date updated successfully");
     onSuccess && onSuccess();
     onClose && onClose();
   } catch (err) {
     if (err.response?.status === 403 && err.response?.data?.error) {
       toast.error(err.response.data.error);
     } else {
       toast.error("Failed to update leave date");
     }
   }
   setLoading(false);
 };


  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white p-6 w-full max-w-4xl rounded-2xl shadow-xl space-y-6 border border-gray-200">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-2xl font-semibold text-gray-800">
            Rolleback Date
          </h3>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X className="w-6 h-6 text-gray-500 hover:text-gray-800 transition-colors" />
          </Button>
        </div>

        <form
          className="grid grid-cols-1 md:grid-cols-2 gap-6 text-black"
          onSubmit={handleSubmit}
        >
   

          {/* Dates and Total Days */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:col-span-2">
            <div>
              <Label className="text-sm font-semibold p-1">
                <span className="text-red-500">*</span>Start Date
              </Label>
              <Input
                type="date"
                name="start_date"
                value={formData.start_date}
                onChange={handleChange}
              />
              {errors.start_date && (
                <p className="text-sm text-red-600 mt-1">{errors.start_date}</p>
              )}
            </div>

            <div>
              <Label className="text-sm font-semibold p-1">
                <span className="text-red-500">*</span>End Date
              </Label>
              <Input
                type="date"
                name="end_date"
                value={formData.end_date}
                onChange={handleChange}
              />
              {errors.end_date && (
                <p className="text-sm text-red-600 mt-1">{errors.end_date}</p>
              )}
            </div>

            <div>
              <Label className="text-sm font-semibold p-1">Total Days</Label>
              <Input
                type="number"
                name="total_days"
                value={formData.total_days}
                disabled
                className="bg-gray-100 text-gray-700 cursor-not-allowed"
              />
              {errors.total_days && (
                <p className="text-sm text-red-600 mt-1">{errors.total_days}</p>
              )}
            </div>
          </div>

        

          {/* Actions */}
          <div className="md:col-span-2 flex justify-end mt-4">
            <Button
              type="submit"
              disabled={loading}
              className="bg-blue-600 text-white hover:bg-blue-700 px-6 py-2 rounded-md"
            >
              {loading ? "Updating..." : "Update"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ChangeDateLeave;