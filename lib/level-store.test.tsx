import { beforeEach, expect, test } from "vitest";
import { useLevelStore } from "@/lib/level-store";

beforeEach(() => {
  localStorage.clear();
  useLevelStore.setState(useLevelStore.getInitialState());
});

const save = (value: string) => localStorage.setItem("level", value);

test("the level is saved and read again", async () => {
  expect(useLevelStore.getState().level).toBe("all");
  useLevelStore.getState().setLevel("senior");
  const saved = localStorage.getItem("level") ?? "";
  expect(JSON.parse(saved).state).toEqual({ level: "senior" });

  useLevelStore.setState({ level: "all" });
  save(saved);
  await useLevelStore.persist.rehydrate();
  expect(useLevelStore.getState().level).toBe("senior");
});

test.each([
  ["an unknown level", '{"state":{"level":"junior"},"version":0}'],
  ["another shape", '{"state":null,"version":0}'],
  ["no JSON", "senior"],
])("%s in localStorage is ignored", async (_name, value) => {
  save(value);
  await useLevelStore.persist.rehydrate();
  expect(useLevelStore.getState().level).toBe("all");
  expect(useLevelStore.getState().setLevel).toBeTypeOf("function");
});
