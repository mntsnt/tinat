"use client";

import { useEffect, useState } from "react";

interface DashboardGreetingProps {
  userId: string;
  firstName: string;
  hasPriorActivity: boolean;
  firstTimeSubtitle: string;
  returningSubtitle: string;
}

type StoredGreetingState = {
  welcomed: boolean;
  visits: number;
};

type SessionGreetingType = "welcome" | "time" | "welcome_back";

function getTimeOfDayGreeting(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

function resolveGreetingText(type: SessionGreetingType): string {
  if (type === "welcome") return "Welcome";
  if (type === "welcome_back") return "Welcome back";
  return getTimeOfDayGreeting(new Date().getHours());
}

/**
 * Renders a personalized dashboard greeting that welcomes first-time users once
 * and uses local time-of-day greetings (plus occasional "Welcome back") thereafter.
 */
export function DashboardGreeting({
  userId,
  firstName,
  hasPriorActivity,
  firstTimeSubtitle,
  returningSubtitle,
}: DashboardGreetingProps) {
  const [greeting, setGreeting] = useState<string | null>(null);

  useEffect(() => {
    const storageKey = `tinat:greeting:${userId}`;
    const sessionKey = `tinat:greeting-session:${userId}`;

    try {
      const existingSession = window.sessionStorage.getItem(sessionKey) as SessionGreetingType | null;
      if (existingSession === "welcome" || existingSession === "time" || existingSession === "welcome_back") {
        // Re-evaluate time-of-day dynamically if the session spans morning/afternoon/evening
        setGreeting(resolveGreetingText(existingSession));
        return;
      }

      const raw = window.localStorage.getItem(storageKey);
      const parsed: StoredGreetingState | null = raw ? JSON.parse(raw) : null;

      let chosenType: SessionGreetingType;
      let nextState: StoredGreetingState;

      if (!hasPriorActivity && !parsed?.welcomed) {
        chosenType = "welcome";
        nextState = { welcomed: true, visits: 1 };
      } else {
        const prevVisits = parsed?.visits ?? (hasPriorActivity ? 1 : 0);
        const nextVisits = prevVisits + 1;
        // Show "Welcome back" occasionally (every 4th session) and time-of-day otherwise
        chosenType = nextVisits >= 4 && nextVisits % 4 === 0 ? "welcome_back" : "time";
        nextState = { welcomed: true, visits: nextVisits };
      }

      window.localStorage.setItem(storageKey, JSON.stringify(nextState));
      window.sessionStorage.setItem(sessionKey, chosenType);
      setGreeting(resolveGreetingText(chosenType));
    } catch {
      // Fallback safely if web storage is unavailable
      setGreeting(hasPriorActivity ? getTimeOfDayGreeting(new Date().getHours()) : "Welcome");
    }
  }, [userId, hasPriorActivity]);

  const subtitle = hasPriorActivity ? returningSubtitle : firstTimeSubtitle;

  return (
    <div>
      <h1
        className={`text-xl font-bold tracking-tight text-foreground transition-opacity duration-150 ${
          greeting ? "opacity-100" : "opacity-0"
        }`}
      >
        {greeting ?? "Hello"}, {firstName}
      </h1>
      <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
    </div>
  );
}
