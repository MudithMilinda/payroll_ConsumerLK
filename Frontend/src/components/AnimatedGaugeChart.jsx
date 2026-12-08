import React, { useState, useEffect } from "react";

export const AnimatedGaugeChart = ({ data, interval = 3000, className = "" }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [animatedValue, setAnimatedValue] = useState(0);
  const current = data[currentIndex];

  // Cycle through departments
  useEffect(() => {
    if (!data || data.length === 0) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % data.length);
    }, interval);
    return () => clearInterval(timer);
  }, [data.length, interval]);

  // Animate percentage change
  useEffect(() => {
    if (!current) return;
    const start = animatedValue;
    const end = current.percentage;
    const duration = 800;
    const startTime = performance.now();

    const animate = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedValue(start + (end - start) * eased);
      if (progress < 1) requestAnimationFrame(animate);
    };

    requestAnimationFrame(animate);
  }, [currentIndex]);

  if (!current) {
    return <p className="text-sm text-muted-foreground">No data available</p>;
  }

  const radius = 87;
  const strokeWidth = 25;
  const fullCirc = Math.PI * radius;
  const offset = fullCirc * (1 - animatedValue / 100);

  const getColor = (val) => {
    if (val >= 80) return "#ef4444"; // red-500
    if (val >= 50) return "#eab308"; // yellow-500
    return "#22c55e"; // green-500
  };

  return (
    <div className={`flex flex-col items-center space-y-3 ${className}`}>
      {/* Gauge */}
      <div className="relative w-[200px] h-[100px]">
        <svg width="200" height="100" viewBox="0 0 200 100">
          {/* Background arc */}
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke="#e5e7eb"
            strokeWidth={strokeWidth}
            strokeDasharray={fullCirc}
            strokeDashoffset={0}
            transform="rotate(-180 100 100)"
          />
          {/* Animated arc */}
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke={getColor(animatedValue)}
            strokeWidth={strokeWidth}
            strokeDasharray={fullCirc}
            strokeDashoffset={offset}
            strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 0.4s ease-out" }}
            transform="rotate(-180 100 100)"
          />
        </svg>

        {/* Center Text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pt-6">
          <div className="text-3xl font-bold">{Math.round(animatedValue)}%</div>
          <div className="text-xs text-muted-foreground">{current.formatted}</div>
        </div>
      </div>

      {/* Department Info */}
      <div className="text-center">
        <h3 className="font-semibold text-lg">{current.dept}</h3>
        <p className="text-sm text-muted-foreground">
          {current.formatted} overtime this month
        </p>
      </div>

      {/* Dots Indicator */}
      <div className="flex space-x-1">
        {data.map((_, i) => (
          <div
            key={i}
            className={`w-2 h-2 rounded-full transition-all ${
              i === currentIndex ? "bg-primary scale-125" : "bg-gray-300"
            }`}
          />
        ))}
      </div>

      {/* Department Summary Grid */}
      <div className="grid grid-cols-5 gap-2 mt-2 w-full max-w-md">
        {data.map((dept, i) => (
          <div
            key={dept.dept}
            onClick={() => setCurrentIndex(i)}
            className={`cursor-pointer text-center p-2 text-xs rounded-md transition-all ${
              i === currentIndex
                ? "bg-primary/10 border border-primary"
                : "bg-gray-100 hover:bg-gray-200"
            }`}
          >
            <div className="font-medium">{dept.dept.slice(0, 3)}</div>
            <div className="text-muted-foreground">{dept.percentage}%</div>
          </div>
        ))}
      </div>
    </div>
  );
};
