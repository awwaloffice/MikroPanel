import { useEffect, useRef } from "react";
import toast from "react-hot-toast";
import useAuthStore from "../store/authStore";

export default function useAutoLogout(timeoutMinutes = 30) {
  const timerRef = useRef(null);
  const { accessToken, logout } = useAuthStore();

  useEffect(() => {
    if (!accessToken) return;

    const timeoutMs = timeoutMinutes * 60 * 1000;

    const logoutUser = () => {
  logout();
  localStorage.removeItem("auth-storage");
  toast.error("Auto logout: 30 minutes inactive");
  window.location.href = "/login";
};

    const resetTimer = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }

      timerRef.current = setTimeout(logoutUser, timeoutMs);
    };

    const events = [
      "mousemove",
      "mousedown",
      "keydown",
      "scroll",
      "touchstart",
      "click",
    ];

    events.forEach((event) => {
      window.addEventListener(event, resetTimer);
    });

    resetTimer();

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }

      events.forEach((event) => {
        window.removeEventListener(event, resetTimer);
      });
    };
  }, [accessToken, logout, timeoutMinutes]);
}