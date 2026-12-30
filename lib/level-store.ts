import { z } from "zod";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { levelSchema } from "@/lib/schemas/question";

export const levelChoiceSchema = z.enum(["all", ...levelSchema.options]);

export type LevelChoice = z.infer<typeof levelChoiceSchema>;

interface LevelState {
  level: LevelChoice;
  setLevel: (level: LevelChoice) => void;
}

const savedStateSchema = z.object({ level: levelChoiceSchema });

/**
 * The level for "Next question", for all topics. The server and the first
 * render in the browser use "all", so they always match. The saved level
 * follows right after.
 */
export const useLevelStore = create<LevelState>()(
  persist(
    (set) => ({
      level: "all",
      setLevel: (level) => set({ level }),
    }),
    {
      name: "level",
      partialize: ({ level }) => ({ level }),
      // The user or an older version can have saved anything.
      merge: (saved, state) => ({
        ...state,
        ...savedStateSchema.safeParse(saved).data,
      }),
    },
  ),
);
