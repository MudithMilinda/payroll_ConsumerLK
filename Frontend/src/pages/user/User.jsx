import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import Breadcrumb from "components/ui/Breadcrumb";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/Table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import { Card, CardContent } from "components/ui/Card";
import { usePageHeader } from "components/AppPageHeader";
import { Plus, Search, Pencil, Power, Shield, MonitorSmartphone, ArrowLeft, ContactRound } from "lucide-react";
import CreateUser from "./create-user";
import EditUser from "./edit-user";
import RoleCreate from "./role-create";
import { useAuth } from "context/AuthContext";

const RowActions = ({ user, onEdit, onToggleStatus, onManagePermissions, canEdit, canDelete, showUserPermissions }) => {
  const isUserActive = user.status === 1;
  return (
    <div className="flex items-center gap-2">
      {canEdit && (
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onEdit}>
          <Pencil className="h-4 w-4" />
        </Button>
      )}
      {showUserPermissions && (
        <Button size="icon" variant="ghost" className="h-8 w-8 text-violet-600 hover:text-violet-800 hover:bg-violet-50" onClick={onManagePermissions} title={`Manage permissions for ${user.name}`}>
          <ContactRound className="h-5 w-5" />
        </Button>
      )}
      {canDelete && (
        <Button
          size="icon"
          variant="ghost"
          className={`h-8 w-8 ${isUserActive ? "text-red-600" : "text-green-600"
            }`}
          onClick={() => onToggleStatus(user)} // Pass the entire user object
        >
          <Power className="h-4 w-4" /> {/* Power icon for activate/deactivate */}
        </Button>
      )}
    </div>
  );
};

const User = () => {
  const navigate = useNavigate();
  const { hasPermission, userRole } = useAuth();
  const currentRole = (userRole || localStorage.getItem("userRole") || "").toLowerCase();
  const isSuperAdmin = currentRole === "superadmin";
  const [activeTab, setActiveTab] = useState("users"); // "users" | "roles"
  const canEditUser = hasPermission("user.edit");
  const canDeleteUser = hasPermission("user.delete");
  const canCreateUser = hasPermission("user.create");
  const [users, setUsers] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("10");
  const [currentPage, setCurrentPage] = useState(1);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [managedUsers, setManagedUsers] = useState([]);
  const [permissionMode, setPermissionMode] = useState(null);
  const [managingUsersLoading, setManagingUsersLoading] = useState(false);
  const hasRendered = useRef(false);

  useEffect(() => {
    if (hasRendered.current) return;
    hasRendered.current = true;
    fetchUsers();
    const token = localStorage.getItem("authToken");
    axios.get("/company", { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => setPermissionMode(String(response.data?.data?.permission_management_mode || "").toLowerCase() === "role" ? "role" : "user"))
      .catch(() => setPermissionMode("user"));
  }, []);

  // Function to fetch users from the API
  const fetchUsers = async () => {
    try {
      const token = localStorage.getItem("authToken"); // or sessionStorage, wherever you saved it
      const res = await axios.get("/user", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setUsers(res.data);
    } catch (err) {
      console.error("Failed to fetch users:", err);
      toast.error("Failed to load users");
    }
  };

  const fetchManagedUsers = async () => {
    try {
      setManagingUsersLoading(true);
      const token = localStorage.getItem("authToken");
      const response = await axios.get("/user/manage-users", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setManagedUsers(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      console.error("Failed to load managed users:", error);
      toast.error(error.response?.data?.error || "Failed to load users");
    } finally {
      setManagingUsersLoading(false);
    }
  };

  const openManageUsers = () => {
    setActiveTab("manage-users");
    fetchManagedUsers();
  };

  const handleMultiDeviceToggle = async (managedUser) => {
    const enabled = Number(managedUser.allow_multi_device_login) !== 1;
    try {
      const token = localStorage.getItem("authToken");
      await axios.put(
        `/user/manage-users/${managedUser.id}/multi-device`,
        { allow_multi_device_login: enabled },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setManagedUsers((current) => current.map((user) => (
        user.id === managedUser.id ? { ...user, allow_multi_device_login: enabled ? 1 : 0 } : user
      )));
      toast.success(`Multiple-device login ${enabled ? "enabled" : "disabled"} for ${managedUser.name}.`);
    } catch (error) {
      console.error("Failed to update multiple-device login:", error);
      toast.error(error.response?.data?.error || "Failed to update user access");
    }
  };


  // In user-wise mode, SuperAdmin must be able to select the primary Admin
  // account and assign its individual permissions. Other users never see it.
  const showPrimaryAdmin = isSuperAdmin && permissionMode === "user";
  const filteredUsers = users
    .filter((user) => showPrimaryAdmin || user.id !== 1)
    .filter(
      (user) =>
        user.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        user.email?.toLowerCase().includes(searchTerm.toLowerCase())
    );

  // Pagination logic
  const entriesNum = parseInt(entriesPerPage);
  const totalPages = Math.ceil(filteredUsers.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentEmployees = filteredUsers.slice(startIndex, endIndex);

  // Handler for opening the create user form
  const handleCreateUser = () => setShowCreateForm(true);

  // Handler for changing entries per page
  const handleEntriesPerPageChange = (value) => {
    setEntriesPerPage(value);
    setCurrentPage(1); // Reset to first page when entries per page changes
  };

  // Function to get status badge styling
  const getStatusBadge = (status) => {
    const isActive = status === 1;
    return (
      <span
        className={`px-2 py-1 rounded-full text-xs font-semibold ${isActive ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
          }`}
      >
        {isActive ? "Active" : "Deactive"}
      </span>
    );
  };

  // Handler for opening the edit user form
  const handleEditUser = (user) => {
    setEditingUser(user);
  };

  const handleManageUserPermissions = (user) => {
    navigate(`/user/permission/user?userId=${user.id}`);
  };

  const confirmToggleStatus = (onConfirm, isActivating) => {
    const title = isActivating ? "Confirm Activation" : "Confirm Deactivation";
    const message = isActivating
      ? "Are you sure you want to activate this user?"
      : "Are you sure you want to deactivate this user?";
    const confirmButtonText = isActivating ? "Yes" : "Yes";
    const iconColor = isActivating ? "text-green-600" : "text-red-600";

    toast.info(
      ({ closeToast }) => (
        <div className="w-[360px] z-[9999] bg-white border border-gray-300 rounded-xl shadow-lg p-5">
          <div className="flex items-start gap-3">
            <Power className={`${iconColor} mt-1`} size={24} />
            <div className="flex flex-col">
              <h2 className={`text-lg font-semibold ${iconColor}`}>{title}</h2>
              <p className="text-sm text-gray-700 mt-1">{message}</p>
            </div>
          </div>
          <div className="mt-5 flex justify-end gap-3">
            <button
              onClick={() => {
                onConfirm();
                closeToast();
              }}
              className={`${isActivating
                ? "bg-green-600 hover:bg-green-700 border-green-800"
                : "bg-red-600 hover:bg-red-700"
                } text-white font-medium px-4 py-2 rounded-lg`}
            >
              {confirmButtonText}
            </button>
            <button
              onClick={closeToast}
              className="bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium px-4 py-2 rounded-lg"
            >
              Cancel
            </button>
          </div>
        </div>
      ),
      {
        position: "top-right",
        autoClose: false,
        closeOnClick: false,
        draggable: false,
        closeButton: false,
        pauseOnHover: false,
      }
    );
  };

  const handleToggleUserStatus = (userToToggle) => {
    setEditingUser(null);
    const newStatus = userToToggle.status === 1 ? 0 : 1;
    const isActivating = newStatus === 1;

    setTimeout(() => {
      confirmToggleStatus(async () => {
        try {
          const token = localStorage.getItem("authToken");

          await axios.put(
            `/user/${userToToggle.id}/status`,
            { status: newStatus },
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }
          );

          setUsers((prevUsers) =>
            prevUsers.map((user) =>
              user.id === userToToggle.id ? { ...user, status: newStatus } : user
            )
          );

          toast.success(
            `User successfully ${isActivating ? "activated" : "deactivated"}.`
          );
        } catch (error) {
          console.error("Failed to toggle user status:", error);
          toast.error(
            `Failed to ${isActivating ? "activate" : "deactivate"} user.`
          );
        }
      }, isActivating);
    }, 100);
  };


  usePageHeader(
    {
      actions: isSuperAdmin ? (
        <div className="flex items-center gap-1 bg-slate-100/90 border border-slate-200/80 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab("users")}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
              activeTab === "users"
                ? "bg-blue-600 text-white shadow-sm shadow-blue-600/20"
                : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
            }`}
          >
            Users
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("roles")}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
              activeTab === "roles"
                ? "bg-blue-600 text-white shadow-sm shadow-blue-600/20"
                : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
            }`}
          >
            <Shield className={`w-3.5 h-3.5 ${activeTab === "roles" ? "text-blue-100" : "text-blue-600"}`} />
            Role Create
            <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${
              activeTab === "roles" ? "bg-white/20 text-white" : "bg-blue-50 text-blue-700"
            }`}>
              Superadmin Only
            </span>
          </button>
        </div>
      ) : null,
    },
    [activeTab, isSuperAdmin]
  );

  return (
    <>
      <div className="space-y-2">
        <Card>
          <CardContent className="space-y-4 pt-6">
            {isSuperAdmin && activeTab === "roles" ? (
              <RoleCreate onRoleCreated={fetchUsers} />
            ) : isSuperAdmin && activeTab === "manage-users" ? (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2"><MonitorSmartphone className="h-5 w-5 text-indigo-600" /> Manage Users</h2>
                    <p className="text-sm text-gray-500">Control whether each account can sign in from multiple devices at the same time.</p>
                  </div>
                  <Button variant="outline" onClick={() => setActiveTab("users")} className="gap-2"><ArrowLeft className="h-4 w-4" /> Back to Users</Button>
                </div>
                <div className="border rounded-md overflow-x-auto">
                  <Table>
                    <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Role</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Multiple Devices</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {managingUsersLoading ? (
                        <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">Loading users…</TableCell></TableRow>
                      ) : managedUsers.length === 0 ? (
                        <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No users found.</TableCell></TableRow>
                      ) : managedUsers.map((managedUser) => {
                        const enabled = Number(managedUser.allow_multi_device_login) === 1;
                        return <TableRow key={managedUser.id}>
                          <TableCell className="font-medium">{managedUser.name}</TableCell>
                          <TableCell>{managedUser.email}</TableCell>
                          <TableCell>{managedUser.role}</TableCell>
                          <TableCell>{getStatusBadge(managedUser.status)}</TableCell>
                          <TableCell className="text-right"><label className="inline-flex items-center gap-2 cursor-pointer"><span className={`text-xs font-medium ${enabled ? "text-emerald-700" : "text-gray-500"}`}>Multiple device</span><input type="checkbox" checked={enabled} onChange={() => handleMultiDeviceToggle(managedUser)} className="h-4 w-4 accent-indigo-600 cursor-pointer" aria-label={`Toggle multiple devices for ${managedUser.name}`} /></label></TableCell>
                        </TableRow>;
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : (
              <>
            {/* Action Bar */}
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
              <div className="flex flex-wrap gap-3">
                {canCreateUser && (
                  <Button
                    onClick={handleCreateUser}
                    className="flex items-center gap-2"
                  >
                    <Plus className="h-4 w-4" />
                    Create User
                  </Button>
                )}
                {permissionMode === "role" && ["admin", "superadmin"].includes(localStorage.getItem("userRole")) && (
                  <Button
                    onClick={() => navigate("/user/permission")}
                    variant="outline"
                    className="flex items-center gap-2 border-blue-200 text-blue-700 hover:bg-blue-50/50 hover:text-blue-800"
                  >
                    <Shield className="h-4 w-4" />
                    Manage Permissions
                  </Button>
                )}
                {isSuperAdmin && (
                  <Button onClick={openManageUsers} variant="outline" className="flex items-center gap-2 border-indigo-200 text-indigo-700 hover:bg-indigo-50/50 hover:text-indigo-800">
                    <MonitorSmartphone className="h-4 w-4" />
                    Manage Users
                  </Button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Show:</span>
                  <Select
                    value={entriesPerPage}
                    onValueChange={handleEntriesPerPageChange}
                  >
                    <SelectTrigger className="w-20">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">10</SelectItem>
                      <SelectItem value="25">25</SelectItem>{" "}
                      {/* Added more options */}
                      <SelectItem value="50">50</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-sm text-muted-foreground">entries</span>
                </div>

                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                  <Input
                    placeholder="Search user..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 w-64"
                  />
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="border rounded-md">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {currentEmployees.length > 0 ? (
                    currentEmployees.map((user) => (
                      <TableRow key={user.id}>
                        <TableCell>{user.name}</TableCell>
                        <TableCell>{user.email}</TableCell>
                        <TableCell>{user.role}</TableCell>
                        <TableCell>{getStatusBadge(user.status)}</TableCell>
                        <TableCell>
                          <RowActions
                            user={user}
                            onEdit={() => handleEditUser(user)}
                            onToggleStatus={handleToggleUserStatus} // Pass the new handler
                            onManagePermissions={() => handleManageUserPermissions(user)}
                            showUserPermissions={permissionMode === "user" && canEditUser}
                            canEdit={canEditUser}
                            canDelete={canDeleteUser}
                          />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="text-center py-8 text-muted-foreground"
                      >
                        No users found matching your search.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            {filteredUsers.length > 0 && (
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <div>
                  Showing {startIndex + 1} to{" "}
                  {Math.min(endIndex, filteredUsers.length)} of{" "}
                  {filteredUsers.length} entries
                </div>
                {totalPages > 1 && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setCurrentPage(Math.max(1, currentPage - 1))
                      }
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
                      onClick={() =>
                        setCurrentPage(Math.min(totalPages, currentPage + 1))
                      }
                      disabled={currentPage === totalPages}
                    >
                      Next
                    </Button>
                  </div>
                )}
              </div>
            )}
            </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Create Modal */}
      {showCreateForm && (
        <div
          className="fixed inset-0 z-50 bg-black bg-opacity-30 flex justify-center items-center"
          onClick={() => setShowCreateForm(false)}
        >
          <div onClick={(e) => e.stopPropagation()}>
            <CreateUser
              onClose={() => {
                setShowCreateForm(false);
                fetchUsers(); // Re-fetch users after creation
              }}
            />
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 bg-black bg-opacity-30 flex justify-center items-center"
          onClick={() => setEditingUser(null)}
        >
          <div onClick={(e) => e.stopPropagation()}>
            <EditUser
              user={editingUser}
              onClose={() => {
                setEditingUser(null);
                fetchUsers(); // Re-fetch users after edit
              }}
            />
          </div>
        </div>
      )}
    </>
  );
};

export default User;
