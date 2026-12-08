import React, { useState, useEffect } from "react";
import axios from "api/axios";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "components/ui/Table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "components/ui/Select";
import { CardTitle } from "components/ui/Card";
import { Search, Pencil } from "lucide-react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import usePermissions from "hooks/usePermissions";

const RowActions = ({ onEdit, canEdit }) => (
  <div className="flex items-center gap-2">
    {canEdit && (
      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onEdit}>
        <Pencil className="h-4 w-4" />
      </Button>
    )}
  </div>
);

const OvertimeSetting = () => {
  const [settings, setSettings] = useState([]);
  const [rate, setRate] = useState("");
  const [editId, setEditId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);

  const { canView, canEdit, loading } = usePermissions();

  const fetchOvertimeSettings = async () => {
    const res = await axios.get("/overtimesetting");
    setSettings(res.data);
  };

  useEffect(() => {
    fetchOvertimeSettings();
  }, []);

  const handleEdit = (id) => {
    const item = settings.find((s) => s.id === id);
    if (item) {
      setEditId(item.id);
      setRate(item.rate);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await axios.put(`/overtimesetting/${editId}`, { rate });
      toast.success("Updated successfully!");
      setEditId(null);
      setRate("");
      fetchOvertimeSettings();
    } catch (err) {
      toast.error("Update failed");
      console.error(err);
    }
  };

  const filtered = settings.filter((s) =>
    s.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const entriesNum = parseInt(entriesPerPage);
  const totalPages = Math.ceil(filtered.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentList = filtered.slice(startIndex, endIndex);

  if (loading) return <div className="p-6 text-center">Loading...</div>;
  if (!canView('overtime_setting')) return <div className="p-6 text-center text-gray-500">You do not have permission to view overtime settings.</div>;

  return (
    <div className="p-4 mx-auto my-5 shadow-md rounded-xl bg-gray-100 max-w-full md:max-w-7xl">
      <ToastContainer position="top-right" autoClose={3000} />
      <div className="overflow-hidden grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-12 bg-white p-4 md:p-6 rounded-xl shadow">
          <CardTitle className="text-lg md:text-2xl mb-4">Overtime Settings</CardTitle>

          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center mb-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Show:</span>
              <Select
                value={entriesPerPage}
                onValueChange={(value) => {
                  setEntriesPerPage(value);
                  setCurrentPage(1);
                }}
              >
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

            <div className="relative w-full sm:w-64 ml-auto">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Search overtime setting..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          {/* Responsive Table Container */}
          <div className="max-h-[340px] overflow-y-auto overflow-x-auto border rounded">
            <Table className="min-w-[600px] md:min-w-full">
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Rate</TableHead>
                  {canEdit('overtime_setting') && (
                    <TableHead>Actions</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentList.length > 0 ? (
                  currentList.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>{item.name}</TableCell>
                      <TableCell>{item.rate}</TableCell>
                      {canEdit('overtime_setting') && (
                        <TableCell>
                          <RowActions onEdit={() => handleEdit(item.id)} canEdit={canEdit('overtime_setting')} />
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center py-8 text-muted-foreground">
                      No entries found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {filtered.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between text-sm text-muted-foreground mt-4 gap-2">
              <div>
                Showing {startIndex + 1} to {Math.min(endIndex, filtered.length)} of {filtered.length} entries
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
                  <span>Page {currentPage} of {totalPages}</span>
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

          {canEdit('overtime_setting') && editId && (
            <form className="mt-8 border-t pt-6" onSubmit={handleSubmit}>
              <CardTitle>Edit Overtime Rate</CardTitle>
              <div className="flex flex-col gap-2 mt-4 max-w-xs">
                <label className="text-sm font-bold text-gray-700">Rate</label>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Enter rate"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                  required
                />
                <Button type="submit" className="mt-2 w-fit">Update Rate</Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default OvertimeSetting;
