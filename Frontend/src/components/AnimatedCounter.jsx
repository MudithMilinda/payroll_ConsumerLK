import React, { useEffect, useState } from "react";

export const AnimatedCounter = ({ 
  value, 
  duration = 2000,
  className = ""
}) => {
  const [displayValue, setDisplayValue] = useState("0");
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    const numericValue = parseInt(value.replace(/\D/g, ''));
    const suffix = value.replace(/\d/g, '');

    if (isNaN(numericValue)) {
      setDisplayValue(value);
      return;
    }

    setIsAnimating(true);
    const startTime = Date.now();
    const startValue = 0;

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);

      // Ease-out cubic function
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const currentValue = Math.floor(startValue + (numericValue - startValue) * easeOut);

      setDisplayValue(currentValue + suffix);

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        setIsAnimating(false);
      }
    };

    const timeout = setTimeout(() => {
      requestAnimationFrame(animate);
    }, 100);

    return () => clearTimeout(timeout);
  }, [value, duration]);

  return (
    <span className={`${className} ${isAnimating ? "animate-number-pop" : ""}`}>
      {displayValue}
    </span>
  );
};
