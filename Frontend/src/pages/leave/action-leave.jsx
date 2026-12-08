import React from "react";
import { Button } from "components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "components/ui/Card";
import { Label } from "components/ui/Label";
import { X } from "lucide-react";
import "react-toastify/dist/ReactToastify.css";

const ActionLeave = ({ onClose, leave, onApprove, onReject, canApprove = true, canReject = true }) => {
  // Removed unused leaves state and fetchLeaves logic
  if (!leave) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-hidden bg-white">
       
        <CardHeader className="bg-gradient-to-r from-blue-50 to-indigo-50">
          <div className="flex items-center justify-between">
            <CardTitle className="text-blue-900 italic">Leave Action (Approved/Reject)</CardTitle>
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X className="w-6 h-6 text-gray-500 hover:text-gray-800 transition-colors" />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-8 overflow-y-auto max-h-[60vh] space-y-8">
          {/* Main details section */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-y-6 gap-x-12">
            <div>
              <Label>Employee Name</Label>
              <p className="text-lg font-semibold text-gray-900">
                {leave.employee_name || leave.employee_firstname} ({leave.employeeId})
              </p>
            </div>

            <div>
              <Label>Leave Type</Label>
              <p className="text-lg font-semibold text-gray-900">
                {leave.leave_type} ({leave.leave_type_days})
              </p>
            </div>

            <div>
              <Label>Applied On</Label>
              <p className="text-lg font-semibold text-gray-900">
                {new Date(leave.applied_on).toLocaleDateString("en-CA")}
              </p>
            </div>

            <div>
              <Label>Start Date</Label>
              <p className="text-lg font-semibold text-gray-900">
                {new Date(leave.start_date).toLocaleDateString("en-CA")}
              </p>
            </div>

            <div>
              <Label>End Date</Label>
              <p className="text-lg font-semibold text-gray-900">
                {new Date(leave.end_date).toLocaleDateString("en-CA")}
              </p>
            </div>

            <div>
              <Label>Total Days</Label>
              <p className="text-lg font-semibold text-gray-900">
                {leave.total_days}
              </p>
            </div>

            <div className="md:col-span-2 lg:col-span-3">
              <Label>Status</Label>
              <p
                className={`text-lg font-bold capitalize ${
                  leave.status === "approved"
                    ? "text-green-600"
                    : leave.status === "rejected"
                    ? "text-red-600"
                    : "text-yellow-600"
                }`}
              >
                {leave.status}
              </p>
            </div>
          </div>

          {/* Reason section */}
          <div>
            <Label>Reason</Label>
            <div className="mt-2 bg-gray-50 border border-gray-200 rounded-lg p-5 text-gray-800 leading-relaxed max-w-full overflow-hidden whitespace-pre-line shadow-inner">
              {leave.reason}
            </div>
          </div>
        </CardContent>

        <div className="border-t border-gray-100 p-6 bg-gray-50 flex flex-col sm:flex-row justify-end gap-4">
          {canApprove && (
            <Button
              className="bg-green-600 hover:bg-green-700 text-white shadow-md hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2"
              onClick={() => {
                onApprove(leave.id);
                onClose(); 
              }}
            >
              Approve
            </Button>
          )}

          {canReject && (
            <Button
              className="bg-red-500 hover:bg-red-600 text-white shadow-md hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2"
              onClick={() => {
                onReject(leave.id);
                onClose(); 
              }}
            >
              Reject
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
};

export default ActionLeave;
