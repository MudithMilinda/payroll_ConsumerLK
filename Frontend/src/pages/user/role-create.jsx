import React, { useState, useEffect } from "react";
import axios from "api/axios";
import { Card, CardContent, CardHeader, CardTitle } from "components/ui/Card";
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
import { Plus, Trash2, Shield, Lock, Users } from "lucide-react";
import { toast } from "react-toastify";

const RoleCreate = ({ onRoleCreated }) => {
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [parentRole, setParentRole] = useState("admin");
  const [deletingId, setDeletingId] = useState(null);

  const fetchRoles = async () => {
    try {
      setLoading(true);
      const res = await axios.get("/create-users/roles");
      const list = Array.isArray(res.data) ? res.data : [];
      setRoles(list);
    } catch (err) {
      console.error("Failed to load roles:", err);
      toast.error("Failed to fetch roles from database");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoles();
  }, []);

  const handleCreateRole = async (e) => {
    e.preventDefault();
    const trimmed = newRoleName.trim();
    if (!trimmed) {
      toast.error("Please enter a role name");
      return;
    }
    if (trimmed.toLowerCase() === "superadmin") {
      toast.error("Cannot create a superadmin role");
      return;
    }

    try {
      setSubmitting(true);
      const res = await axios.post("/create-users/roles", {
        name: trimmed,
        parent_role_name: parentRole || "admin",
      });

      toast.success(res.data.message || `Role '${trimmed}' created successfully!`);
      setNewRoleName("");
      fetchRoles();
      if (onRoleCreated) onRoleCreated();
    } catch (err) {
      console.error("Error creating role:", err);
      const msg = err.response?.data?.error || "Failed to create role";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRole = async (role) => {
    if (["admin", "superadmin"].includes(role.name.toLowerCase())) {
      toast.warning("Core system roles cannot be deleted");
      return;
    }

    if (role.user_count > 0) {
      toast.error(
        `Cannot delete role '${role.name}' because ${role.user_count} user(s) currently have this role. Please reassign them first.`
      );
      return;
    }

    if (
      !window.confirm(
        `Are you sure you want to delete role '${role.name}'? This will also remove any assigned permissions for this role.`
      )
    ) {
      return;
    }

    try {
      setDeletingId(role.id);
      await axios.delete(`/create-users/roles/${role.id}`);
      toast.success(`Role '${role.name}' deleted successfully!`);
      fetchRoles();
      if (onRoleCreated) onRoleCreated();
    } catch (err) {
      console.error("Error deleting role:", err);
      const msg = err.response?.data?.error || "Failed to delete role";
      toast.error(msg);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Notice */}
      <div className="flex items-center gap-3 p-4 bg-purple-50 border border-purple-200 rounded-xl text-purple-900 text-sm">
        <Shield className="w-5 h-5 text-purple-600 flex-shrink-0" />
        <div>
          <span className="font-semibold">Superadmin Role Management: </span>
          Roles created here are saved in the database and automatically appear
          in the <strong>Create User</strong> role dropdown. Their permissions can
          then be customized under <strong>Manage Permissions</strong>.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Create Role Form */}
        <Card className="lg:col-span-1 shadow-sm border border-gray-200">
          <CardHeader className="border-b bg-gray-50/50">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Plus className="w-4 h-4 text-blue-600" />
              Create New Role
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <form onSubmit={handleCreateRole} className="space-y-4">
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">
                  Role Name <span className="text-red-500">*</span>
                </label>
                <Input
                  type="text"
                  placeholder="e.g. Finance, Audit, Supervisor"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  disabled={submitting}
                  required
                  className="w-full"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Unique name for the role (letters, numbers, underscores).
                </p>
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">
                  Parent Role
                </label>
                <select
                  value={parentRole}
                  onChange={(e) => setParentRole(e.target.value)}
                  disabled={submitting}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="admin">admin (Managed by Admin)</option>
                  <option value="superadmin">superadmin (Managed by Superadmin)</option>
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  Determines which administrator can manage permissions for this role.
                </p>
              </div>

              <Button
                type="submit"
                disabled={submitting || !newRoleName.trim()}
                className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Plus className="w-4 h-4" />
                {submitting ? "Creating..." : "Save Role"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Right Column: Existing Roles Table */}
        <Card className="lg:col-span-2 shadow-sm border border-gray-200">
          <CardHeader className="border-b bg-gray-50/50 flex flex-row items-center justify-between">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Users className="w-4 h-4 text-purple-600" />
              Existing Database Roles ({roles.length})
            </CardTitle>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchRoles}
              disabled={loading}
              className="text-xs"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-gray-50/70">
                    <TableHead className="font-semibold text-xs">Role Name</TableHead>
                    <TableHead className="font-semibold text-xs">Parent Role</TableHead>
                    <TableHead className="font-semibold text-xs text-center">
                      Assigned Users
                    </TableHead>
                    <TableHead className="font-semibold text-xs text-right">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roles.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="text-center py-8 text-gray-500 text-sm"
                      >
                        {loading ? "Loading roles..." : "No roles found in database."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    roles.map((role) => {
                      const isSystemRole = ["admin", "superadmin"].includes(
                        role.name.toLowerCase()
                      );
                      const hasUsers = role.user_count > 0;

                      return (
                        <TableRow key={role.id} className="hover:bg-gray-50/50">
                          <TableCell className="font-medium text-sm">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-gray-900">
                                {role.name.charAt(0).toUpperCase() + role.name.slice(1)}
                              </span>
                              {isSystemRole && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 border border-blue-200">
                                  <Lock className="w-2.5 h-2.5" />
                                  System
                                </span>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="text-xs text-gray-600">
                            <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-mono text-[11px]">
                              {role.parent_role_name || "None"}
                            </span>
                          </TableCell>

                          <TableCell className="text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${
                                hasUsers
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-gray-100 text-gray-500"
                              }`}
                            >
                              {role.user_count || 0} user{role.user_count !== 1 ? "s" : ""}
                            </span>
                          </TableCell>

                          <TableCell className="text-right">
                            {isSystemRole ? (
                              <span className="text-xs text-gray-400 italic">
                                Protected
                              </span>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleDeleteRole(role)}
                                disabled={deletingId === role.id || hasUsers}
                                title={
                                  hasUsers
                                    ? "Cannot delete: Users are assigned to this role"
                                    : "Delete role"
                                }
                                className={`h-8 w-8 p-0 text-red-600 hover:text-red-800 hover:bg-red-50 ${
                                  hasUsers ? "opacity-40 cursor-not-allowed" : ""
                                }`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default RoleCreate;
