import { describe, it, expect } from "vitest";
import {
  transformFormDataForApi,
  transformApiDataForForm,
  type PreferencesFormData,
} from "../preferences";

// Autosave sends a single field through the transform; the rest are absent.
const single = (data: Partial<PreferencesFormData>) =>
  transformFormDataForApi(data as PreferencesFormData);

describe("transformFormDataForApi — smoker", () => {
  it("maps the UI values to the backend vocabulary", () => {
    expect(single({ smoker: "non-smoker" }).smoker).toBe("no");
    expect(single({ smoker: "smoker" }).smoker).toBe("yes");
  });

  it("leaves smoker out when the field is absent (single-field autosave)", () => {
    const payload = single({ additional_info: "Quiet, works from home" });

    expect(payload).not.toHaveProperty("smoker");
  });

  it("sends null when the user deselects the answer", () => {
    expect(single({ smoker: "" }).smoker).toBeNull();
    expect(single({ smoker: null }).smoker).toBeNull();
  });

  it("passes an existing backend value through", () => {
    expect(single({ smoker: "no-preference" }).smoker).toBe("no-preference");
  });

  it("round-trips non-smoker through load and save", () => {
    const form = transformApiDataForForm({ smoker: "no" });

    expect(form.smoker).toBe("non-smoker");
    expect(single({ smoker: form.smoker }).smoker).toBe("no");
  });
});

describe("transformFormDataForApi — flexible_budget", () => {
  it("derives flexible_budget from the flexibility toggle", () => {
    expect(
      single({ move_in_flexibility: "flexible" }).flexible_budget,
    ).toBe(true);
    expect(single({ move_in_flexibility: "" }).flexible_budget).toBe(false);
  });

  it("leaves flexible_budget out when the toggle is absent (single-field autosave)", () => {
    const payload = single({ additional_info: "Quiet, works from home" });

    expect(payload).not.toHaveProperty("flexible_budget");
  });

  it("round-trips a flexible budget through load and save", () => {
    const form = transformApiDataForForm({ flexible_budget: true });

    expect(form.move_in_flexibility).toBe("flexible");
    expect(
      single({ move_in_flexibility: form.move_in_flexibility }).flexible_budget,
    ).toBe(true);
  });
});
