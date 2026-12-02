import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { CreatePreferencesDto } from "./create-preferences.dto";
import { UpdatePreferencesDto } from "./update-preferences.dto";

/** Mirrors the global ValidationPipe: transform first, then validate. */
async function parse<T extends object>(
  cls: new () => T,
  body: Record<string, unknown>,
) {
  const dto = plainToInstance(cls, body);
  const errors = await validate(dto);
  return { dto, errors };
}

describe("CreatePreferencesDto — square meters", () => {
  it("rounds a decimal area from the sq ft converter instead of rejecting it", async () => {
    // 500 sq ft and 1000 sq ft as the wizard sends them
    const { dto, errors } = await parse(CreatePreferencesDto, {
      min_square_meters: 46.45,
      max_square_meters: 92.9,
    });

    expect(errors).toHaveLength(0);
    expect(dto.min_square_meters).toBe(46);
    expect(dto.max_square_meters).toBe(93);
  });

  it("accepts a decimal sent as a string", async () => {
    const { dto, errors } = await parse(CreatePreferencesDto, {
      min_square_meters: "52.5",
    });

    expect(errors).toHaveLength(0);
    expect(dto.min_square_meters).toBe(53);
  });

  it("keeps whole numbers unchanged", async () => {
    const { dto, errors } = await parse(CreatePreferencesDto, {
      min_square_meters: 15,
      max_square_meters: 500,
    });

    expect(errors).toHaveLength(0);
    expect(dto.min_square_meters).toBe(15);
    expect(dto.max_square_meters).toBe(500);
  });

  it("still rejects non-numeric and negative values", async () => {
    const { errors: junk } = await parse(CreatePreferencesDto, {
      min_square_meters: "abc",
    });
    const { errors: negative } = await parse(CreatePreferencesDto, {
      max_square_meters: -3.2,
    });

    expect(junk.map((e) => e.property)).toEqual(["min_square_meters"]);
    expect(negative.map((e) => e.property)).toEqual(["max_square_meters"]);
  });

  it("passes null through so the field can still be cleared", async () => {
    const { dto, errors } = await parse(UpdatePreferencesDto, {
      min_square_meters: null,
    });

    expect(errors).toHaveLength(0);
    expect(dto.min_square_meters).toBeNull();
  });

  it("applies the same rounding on update", async () => {
    const { dto, errors } = await parse(UpdatePreferencesDto, {
      max_square_meters: 46.45,
    });

    expect(errors).toHaveLength(0);
    expect(dto.max_square_meters).toBe(46);
  });
});
