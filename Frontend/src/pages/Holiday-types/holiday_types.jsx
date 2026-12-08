import React, { useState, useEffect } from "react";
import axios from "api/axios";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/Table";
import CustomButton from "components/ui/CustomButton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import { CardTitle } from "components/ui/Card";
import { Search, Pencil, Trash2, RefreshCw } from "lucide-react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import usePermissions from "hooks/usePermissions";
import SetupPageHeader from "pages/PayrollSetup/SetupPageHeader";

const RowActions = ({ onEdit, onDelete, canEdit, canDelete }) => (
  <div className="flex items-center gap-2">
    {canEdit && (
      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onEdit}>
        <Pencil className="h-4 w-4" />
      </Button>
    )}
    {canDelete && (
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8"
        onClick={onDelete}
      >
        <Trash2 className="h-4 w-4 text-red-600" />
      </Button>
    )}
  </div>
);

const HolidayType = () => {
  const [holiday_types, setHolidayTypes] = useState([]);
  const [name, setName] = useState("");
  const [editId, setEditId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);
  const [syncing, setSyncing] = useState(false);

  const { canView, canCreate, canEdit, canDelete, loading } = usePermissions();

  const fetchHolidayTypes = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/holiday-type", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setHolidayTypes(res.data);
    } catch (error) {
      toast.error("Failed to load Holiday Types.");
      console.error(error);
    }
  };

  useEffect(() => {
    fetchHolidayTypes();
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const { data } = await axios.post("/holiday-type/sync");
      await fetchHolidayTypes();
      toast.success(data.added ? `${data.added} holiday type(s) added.` : "Holiday types are already up to date.");
    } catch (error) {
      toast.error(error.response?.data?.error || "Failed to sync holiday types.");
    } finally { setSyncing(false); }
  };

  const handleDeleteHolidayType = async (id) => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.delete(`/holiday-type/${id}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      toast.success("Holiday Type deleted successfully!");
      fetchHolidayTypes();
    } catch (error) {
      toast.error("Failed to delete Holiday Type");
      console.error(error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem("authToken");
      if (editId) {
        await axios.put(`/holiday-type/${editId}`, { name },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
        toast.success("HolidayType updated successfully!");
      } else {
        await axios.post("/holiday-type", { name },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
        toast.success("HolidayType added successfully!");
      }
      setName("");
      setEditId(null);
      fetchHolidayTypes();
    } catch (error) {
      toast.error("Something went wrong.");
      console.error(error);
    }
  };

  const handleEditHolidayType = (id) => {
    const holiday_type = holiday_types.find((b) => b.id === id);
    if (holiday_type) {
      setEditId(holiday_type.id);
      setName(holiday_type.name);
    }
  };

  const handleEntriesPerPageChange = (value) => {
    setEntriesPerPage(value);
    setCurrentPage(1);
  };

  const filteredHolidayTypes = holiday_types.filter((b) =>
    b.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const entriesNum = parseInt(entriesPerPage);
  const totalPages = Math.ceil(filteredHolidayTypes.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentHolidayTypes = filteredHolidayTypes.slice(startIndex, endIndex);

  if (loading) return <div className="p-6 text-center">Loading...</div>;
  if (!canView('holiday_type')) return <div className="p-6 text-center text-gray-500">You do not have permission to view holiday types.</div>;

  return (
    <div className="p-0 m-0">
      <ToastContainer position="top-right" autoClose={3000} />
      <SetupPageHeader
        title="Holiday Calendars"
        description="Manage statutory holidays, public holidays, mercantile days, and special company off days."
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white p-4 md:p-6 rounded-xl shadow">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>HolidayType List</CardTitle>
            {canCreate("holiday_type") && <Button type="button" variant="outline" size="sm" onClick={handleSync} disabled={syncing} className="gap-2"><RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />{syncing ? "Syncing..." : "Sync holiday types"}</Button>}
          </div>
          <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between mt-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Show:</span>
              <Select value={entriesPerPage} onValueChange={handleEntriesPerPageChange}>
                <SelectTrigger className="w-20">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5">5</SelectItem>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                </SelectContent>
              </Select>
              <span className="text-sm text-muted-foreground">entries</span>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Search Holiday Type..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <div className="max-h-[340px] overflow-y-auto mt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Holiday Type</TableHead>
                  {(canEdit('holiday_type') || canDelete('holiday_type')) && (
                    <TableHead>Actions</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentHolidayTypes.length > 0 ? (
                  currentHolidayTypes.map((holiday_type) => (
                    <TableRow key={holiday_type.id}>
                      <TableCell>{holiday_type.name}</TableCell>
                      {(canEdit('holiday_type') || canDelete('holiday_type')) && (
                        <TableCell>
                          <RowActions
                            onEdit={() => handleEditHolidayType(holiday_type.id)}
                            onDelete={() => handleDeleteHolidayType(holiday_type.id)}
                            canEdit={canEdit('holiday_type')}
                            canDelete={canDelete('holiday_type')}
                          />
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center py-8 text-muted-foreground">
                      No Holiday Types found matching your search.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {filteredHolidayTypes.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between text-sm text-muted-foreground mt-4 gap-2">
              <div>
                Showing {startIndex + 1} to {Math.min(endIndex, filteredHolidayTypes.length)} of {filteredHolidayTypes.length} entries
              </div>
              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                    disabled={currentPage === 1}
                  >
                    Previous
                  </Button>
                  <span>
                    Page {currentPage} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                    disabled={currentPage === totalPages}
                  >
                    Next
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        {(canCreate('holiday_type') && !editId) || (canEdit('holiday_type') && editId) ? (
          <div className="lg:col-span-5 bg-white p-4 md:p-6 rounded-xl shadow">
            <CardTitle>{editId ? "Edit Holiday Type" : "Create Holiday Type"}</CardTitle>
            <form className="space-y-4 mt-6" onSubmit={handleSubmit}>
              <div className="flex flex-col gap-1">
                <label className="text-sm text-gray-700 font-bold">
                  Holiday Type Name
                </label>
                <Input
                  type="text"
                  placeholder="Enter Holiday Type Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-center">
                <CustomButton
                  label={editId ? "Update" : "Submit"}
                  onClick={handleSubmit}
                  color="blue"
                  className="!px-4 !py-1"
                />
              </div>
            </form>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default HolidayType;
