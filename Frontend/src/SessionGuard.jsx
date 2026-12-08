import axios from "api/axios";

// Where to send the user once their session has ended.
const LOGIN_PATH = "/login";
// How often to check that the session is still valid (ms).
const HEARTBEAT_MS = 10 * 1000;
// Requests where a 401 just means "wrong credentials", not "session ended".
const IGNORED_URLS = ["/login"];
// 401 responses from the API that really mean "this session is over".
const SESSION_END_MESSAGES = ["Invalid or expired token", "No token provided"];

const JWT_PATTERN = /eyJ[\w-]+\.[\w-]+\.[\w-]+/;

// Finds the logged-in user's JWT wherever the app stored it, so this file does
// not depend on the storage key name. No token = nobody is logged in.
function findToken() {
  for (const store of [localStorage, sessionStorage]) {
    for (let i = 0; i < store.length; i += 1) {
      const match = String(store.getItem(store.key(i)) || "").match(JWT_PATTERN);
      if (match) return match[0];
    }
  }
  return null;
}

function isOnLoginPage() {
  return window.location.pathname.startsWith(LOGIN_PATH);
}

let redirecting = false;

function endSession() {
  if (redirecting) return;
  redirecting = true;

  // Remove the stored token / role / permissions so the login page does not
  // bounce the user straight back into the app.
  localStorage.clear();
  sessionStorage.clear();

  window.location.replace(`${LOGIN_PATH}?reason=session_ended`);
}

if (!window.__sessionGuardStarted) {
  window.__sessionGuardStarted = true;

  // 1) Any API call that comes back "session ended" -> go to the login page.
  axios.interceptors.response.use(
    (response) => response,
    (error) => {
      const url = String(error.config?.url || "");
      const data = error.response?.data || {};
      const isIgnored = IGNORED_URLS.some((path) => url.includes(path));
      const sessionEnded =
        data.code === "SESSION_TERMINATED" || SESSION_END_MESSAGES.includes(data.message);

      if (error.response?.status === 401 && sessionEnded && !isIgnored && findToken() && !isOnLoginPage()) {
        endSession();
      }
      return Promise.reject(error);
    },
  );

  // 2) Heartbeat: works even if the page swallows 401s (e.g. shows
  //    "Access restricted") or the user is just sitting on a page.
  const checkSession = async () => {
    if (redirecting || document.visibilityState === "hidden" || isOnLoginPage()) return;

    const token = findToken();
    if (!token) return;

    try {
      await axios.get("/session/check", { headers: { Authorization: `Bearer ${token}` } });
    } catch (error) {
      if (error.response?.status === 401) endSession();
      // Network errors are ignored; the next check will retry.
    }
  };

  checkSession();
  setInterval(checkSession, HEARTBEAT_MS);
  window.addEventListener("focus", checkSession);
  document.addEventListener("visibilitychange", checkSession);
}