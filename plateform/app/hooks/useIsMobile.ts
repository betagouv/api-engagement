import { useEffect, useState } from "react";

// Mobile : écran étroit, ou téléphone en paysage (assez large pour le desktop, mais trop bas pour sa mise en page).
const MOBILE_QUERY = "(max-width: 767px), (max-height: 500px) and (orientation: landscape)";

export function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const query = window.matchMedia(MOBILE_QUERY);
    setIsMobile(query.matches);
    const onChange = () => setIsMobile(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  return isMobile;
}
