import { useEffect } from "react";
import axios from "api/axios";
import { setDateFormat } from "utils/dateFormat";

const CompanyBrandingLoader = () => {
  useEffect(() => {
    async function fetchCompanySettings() {
      const token = localStorage.getItem("authToken");
      if (!token) return;

      try {
        const res = await axios.get("/company", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = res.data.data;
        setDateFormat(data?.date_format);

        // ✅ Page title
        if (data?.page_title) {
          document.title = data.page_title;
        }

        // ✅ Favicon from S3
        if (data?.favicon) {
          const existingFavicon = document.querySelector("link[rel='icon']");

          if (existingFavicon) {
            existingFavicon.href = data.favicon;
          } else {
            const link = document.createElement("link");
            link.rel = "icon";
            link.type = "image/png";
            link.href = data.favicon;
            document.head.appendChild(link);
          }
        }
      } catch (err) {
        console.error("Failed to fetch company settings:", err);
      }
    }

    fetchCompanySettings();
  }, []);

  return null;
};

export default CompanyBrandingLoader;
