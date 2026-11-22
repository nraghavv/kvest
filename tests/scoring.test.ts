import { describe, expect, it } from "vitest";
import { evaluate, normaliseResponse, questionRule } from "@/lib/scoring";

const rule = { correct: 4, wrong: -1, partial: 0 };
const multi = { correct: 4, wrong: -2, partial: 1 };

describe("scoring", () => {
  it("single correct", () => {
    const key = { correct_options: ["B"], numeric_value: null, numeric_tolerance: 0 };
    expect(evaluate("single", key, { options: ["B"] }, rule)).toMatchObject({ isCorrect: true, marks: 4 });
    expect(evaluate("single", key, { options: ["A"] }, rule)).toMatchObject({ isCorrect: false, marks: -1 });
    expect(evaluate("single", key, {}, rule)).toMatchObject({ attempted: false, isCorrect: null, marks: 0 });
  });

  it("multiple correct with partial marking", () => {
    const key = { correct_options: ["A", "B", "D"], numeric_value: null, numeric_tolerance: 0 };
    expect(evaluate("multiple", key, { options: ["A", "B", "D"] }, multi)).toMatchObject({ isCorrect: true, marks: 4 });
    expect(evaluate("multiple", key, { options: ["A", "B"] }, multi)).toMatchObject({ isCorrect: false, partial: true, marks: 2 });
    expect(evaluate("multiple", key, { options: ["A", "C"] }, multi)).toMatchObject({ isCorrect: false, marks: -2 });
  });

  it("numerical with tolerance", () => {
    const key = { correct_options: [], numeric_value: 6.32, numeric_tolerance: 0.05 };
    expect(evaluate("numerical", key, { numeric: "6.3" }, rule).isCorrect).toBe(true);
    expect(evaluate("numerical", key, { numeric: "6.4" }, rule).isCorrect).toBe(false);
    expect(evaluate("numerical", key, { numeric: "abc" }, rule).isCorrect).toBe(false);
    expect(evaluate("numerical", { ...key, numeric_value: 2, numeric_tolerance: 0 }, { numeric: "2.0" }, rule).isCorrect).toBe(true);
  });

  it("normalises untrusted input", () => {
    expect(normaliseResponse("single", { options: ["B", "A", "<x>"] })).toEqual({ options: ["A"] });
    expect(normaliseResponse("multiple", { options: ["D", "A", "A"] })).toEqual({ options: ["A", "D"] });
    expect(normaliseResponse("numerical", { numeric: "  12 " })).toEqual({ numeric: "12" });
    expect(normaliseResponse("numerical", null)).toEqual({});
  });

  it("question rule uses negative marks", () => {
    expect(questionRule(4, 1, "single")).toEqual({ correct: 4, wrong: -1, partial: 0 });
  });
});
