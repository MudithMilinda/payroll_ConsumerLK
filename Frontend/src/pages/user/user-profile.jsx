import React, { useState, useEffect } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "components/ui/Card";
import { Input } from "components/ui/Input";
import { Button } from "components/ui/Button";
import { toast, ToastContainer } from "react-toastify";
import axios from "api/axios";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import { Eye, EyeOff, Lock } from "lucide-react";
import { useAuth } from "context/AuthContext";

const PasswordInput = ({ label, name, value, onChange }) => {
  const [show, setShow] = useState(false);

  return (
    <div className="relative">
      <label className="block mb-1 text-sm font-medium">{label}</label>
      <Input
        type={show ? "text" : "password"}
        name={name}
        value={value}
        onChange={onChange}
        required
        className="pr-10"
      />
      <button
        type="button"
        className="absolute text-gray-500 right-3 top-9"
        onClick={() => setShow(!show)}
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
};

export default function UserProfile() {
  const navigate = useNavigate();
  const token = localStorage.getItem("authToken");
  const { hasPermission } = useAuth();
  const canEdit = hasPermission("profile.edit");

  const [profile, setProfile] = useState({
    id: null,
    name: "",
    email: "",
    image: "", // file object or key
  });

  const [preview, setPreview] = useState(null); // image preview URL
  const [passwordData, setPasswordData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  /* ================= FETCH USER ================= */
  useEffect(() => {
    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    try {
      jwtDecode(token);

      axios
        .get(`/profile`, { headers: { Authorization: `Bearer ${token}` } })
        .then((res) => {
          const data = res.data;

          setProfile({
            id: data.id,
            name: data.name,
            email: data.email,
            image: data.image, // keep reference if needed
          });

          // always use presigned URL from backend
          if (data.imageUrl) setPreview(data.imageUrl);
          else setPreview("/default-avatar.png"); // fallback
        })
        .catch(() => toast.error("Failed to load profile"));
    } catch (err) {
      localStorage.removeItem("authToken");
      navigate("/login", { replace: true });
    }
  }, [navigate, token]);

  /* ================= PROFILE INPUT ================= */
  const handleProfileChange = (e) => {
    const { name, value } = e.target;
    setProfile((prev) => ({ ...prev, [name]: value }));
  };

  /* ================= IMAGE PREVIEW ================= */
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setProfile((prev) => ({ ...prev, image: file }));
    setPreview(URL.createObjectURL(file)); // instant local preview
  };

  /* ================= UPDATE PROFILE ================= */
  const handleProfileSubmit = async (e) => {
    e.preventDefault();

    try {
      const formData = new FormData();
      formData.append("name", profile.name);
      formData.append("email", profile.email);

      if (profile.image instanceof File) {
        formData.append("image", profile.image);
      }

      const res = await axios.put("/profile/image", formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
        },
      });

      const updated = res.data;

      setProfile((prev) => ({
        ...prev,
        name: updated.name,
        email: updated.email,
        image: updated.image,
      }));

      // Use backend-signed URL if provided
      if (updated.imageUrl) setPreview(updated.imageUrl);

      toast.success("Profile updated successfully!");
    } catch (err) {
      console.error(err);
      toast.error("Profile update failed");
    }
  };

  /* ================= PASSWORD ================= */
  const handlePasswordChange = (e) => {
    const { name, value } = e.target;
    setPasswordData((prev) => ({ ...prev, [name]: value }));
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();

    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    try {
      const res = await axios.post(
        "/profile/change-password",
        { userId: profile.id, ...passwordData },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (res.data.success) {
        toast.success("Password updated");
        setPasswordData({
          currentPassword: "",
          newPassword: "",
          confirmPassword: "",
        });
      }
    } catch {
      toast.error("Password update failed");
    }
  };

  /* ================= UI ================= */
  return (
    <div className="space-y-5">
      <ToastContainer position="top-right" autoClose={1500} />

      {!canEdit && (
        <div className="flex justify-end">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-full">
            <Lock className="w-3.5 h-3.5" />
            View Only — You don't have edit permission
          </span>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {/* PROFILE */}
        <Card>
          <CardHeader>
            <CardTitle>{canEdit ? "Edit Profile" : "My Profile"}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={canEdit ? handleProfileSubmit : (e) => e.preventDefault()} className="space-y-4">
              <div className="flex flex-col items-center space-y-3">
                <img
                  src={preview || "/default-avatar.png"}
                  alt="Profile"
                  className="object-cover w-32 h-32 rounded-full"
                />
                {canEdit && (
                  <input type="file" accept="image/*" onChange={handleImageChange} />
                )}
              </div>

              <Input
                name="name"
                value={profile.name}
                onChange={canEdit ? handleProfileChange : undefined}
                placeholder="Name"
                required
                readOnly={!canEdit}
                className={!canEdit ? "bg-slate-50 text-slate-500 cursor-not-allowed" : ""}
              />

              <Input
                type="email"
                name="email"
                value={profile.email}
                onChange={canEdit ? handleProfileChange : undefined}
                placeholder="Email"
                required
                readOnly={!canEdit}
                className={!canEdit ? "bg-slate-50 text-slate-500 cursor-not-allowed" : ""}
              />

              {canEdit && (
                <Button className="w-full">Save Changes</Button>
              )}
            </form>
          </CardContent>
        </Card>

        {/* PASSWORD */}
        {canEdit ? (
          <Card>
            <CardHeader>
              <CardTitle>Change Password</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                <Input
                  type="password"
                  name="currentPassword"
                  placeholder="Current Password"
                  value={passwordData.currentPassword}
                  onChange={handlePasswordChange}
                  required
                />

                <PasswordInput
                  label="New Password"
                  name="newPassword"
                  value={passwordData.newPassword}
                  onChange={handlePasswordChange}
                />

                <PasswordInput
                  label="Confirm Password"
                  name="confirmPassword"
                  value={passwordData.confirmPassword}
                  onChange={handlePasswordChange}
                />

                <Button className="w-full">Update Password</Button>
              </form>
            </CardContent>
          </Card>
        ) : (
          <Card className="flex items-center justify-center bg-slate-50 border-dashed border-slate-200">
            <CardContent className="text-center py-12">
              <Lock className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-500 font-medium text-sm">Change Password</p>
              <p className="text-slate-400 text-xs mt-1">Requires edit permission</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
