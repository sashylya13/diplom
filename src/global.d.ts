export {};

interface Profile {
  avatarId: string;
  weeklyGoal: number;
}

interface StatsSnapshot {
  totalWorkouts: number;
  totalVolume: number;
  bestDay: string | null;
  bestDayVolume: number;
  updatedAt: string | null;
}

declare global {
  interface Window {
    api: {
      getSession: () => Promise<{ userId: string; login: string } | null>;
      register: (login: string, password: string) => Promise<{ ok: boolean; session?: { userId: string; login: string }; error?: string }>;
      login: (login: string, password: string) => Promise<{ ok: boolean; session?: { userId: string; login: string }; error?: string }>;
      logout: () => Promise<{ ok: boolean }>;
      getStore: () => Promise<{ workouts: any[]; stats?: StatsSnapshot; profile?: Profile }>;
      updateProfile: (patch: Partial<Profile>) => Promise<{ profile: Profile }>;
      addWorkout: (workout: any) => Promise<{ workouts: any[]; stats?: StatsSnapshot }>;
      updateWorkout: (workout: any) => Promise<{ workouts: any[]; stats?: StatsSnapshot }>;
      removeWorkout: (id: string) => Promise<{ workouts: any[]; stats?: StatsSnapshot }>;
    };
  }
}
