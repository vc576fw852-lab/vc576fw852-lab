import { useEffect, useState } from "react";

export interface CounterParts {
  years: number;
  months: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalDays: number;
  totalSeconds: number;
  future: boolean;
}

function computeParts(from: Date, now: Date): CounterParts {
  const future = from.getTime() > now.getTime();
  const earlier = future ? now : from;
  const later = future ? from : now;

  let years = later.getFullYear() - earlier.getFullYear();
  let months = later.getMonth() - earlier.getMonth();
  let days = later.getDate() - earlier.getDate();
  let hours = later.getHours() - earlier.getHours();
  let minutes = later.getMinutes() - earlier.getMinutes();
  let seconds = later.getSeconds() - earlier.getSeconds();

  if (seconds < 0) {
    minutes -= 1;
    seconds += 60;
  }
  if (minutes < 0) {
    hours -= 1;
    minutes += 60;
  }
  if (hours < 0) {
    days -= 1;
    hours += 24;
  }
  if (days < 0) {
    months -= 1;
    const prev = new Date(later.getFullYear(), later.getMonth(), 0);
    days += prev.getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const diffMs = later.getTime() - earlier.getTime();
  const totalSeconds = Math.floor(diffMs / 1000);
  const totalDays = Math.floor(diffMs / 86_400_000);

  return { years, months, days, hours, minutes, seconds, totalSeconds, totalDays, future };
}

export function useCounter(startIso: string | null): CounterParts | null {
  const [, tick] = useState(0);

  useEffect(() => {
    if (!startIso) return;
    const id = window.setInterval(() => tick((n) => (n + 1) % 1_000_000), 1000);
    return () => window.clearInterval(id);
  }, [startIso]);

  if (!startIso) return null;
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return null;
  return computeParts(start, new Date());
}
