import axios from 'axios';


const getBaseURL = () => {
  if (process.env.REACT_APP_API_URL) {
    return process.env.REACT_APP_API_URL;
  }
  // When running standalone or in production build served by Express
  if (typeof window !== "undefined" && window.location.port === "3000") {
    return "http://localhost:30030/api";
  }
  return "/api";
};


const instance = axios.create({
  baseURL: getBaseURL(),
});

instance.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('authToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

export default instance;
