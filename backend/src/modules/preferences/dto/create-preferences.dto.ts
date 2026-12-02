import { ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsOptional,
  IsString,
  IsInt,
  Min,
  Max,
  IsDateString,
  IsIn,
  IsArray,
  IsBoolean,
  IsNumber,
  Matches,
  ValidateNested,
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from "class-validator";
import { Type, Transform } from "class-transformer";
import {
  BUILDING_TYPE_VALUES,
  FURNISHING_VALUES,
  LET_DURATION_LIST_PATTERN,
  LET_DURATION_VALUES,
  PREFERENCE_BILLS_VALUES,
  PROPERTY_TYPE_VALUES,
  normalizeDurationList,
  normalizeVocabularyList,
  normalizeVocabularyValue,
} from "@/common/constants/vocabulary";
import { Pet, PetType, PetSize } from "../../../entities/building.entity";

/**
 * The wizard collects area in square feet and converts it to square meters
 * with two decimals (500 sq ft -> 46.45 m²), while the column is an integer.
 * Round to a whole square meter instead of rejecting the request: a 400 here
 * failed every autosave that carried the area field.
 */
const roundSquareMeters = ({ value }: { value: unknown }): unknown =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.round(value)
    : value;

// Pet DTO matching Property.pets structure
class PetDto implements Pet {
  @IsString()
  @IsIn(["dog", "cat", "other"])
  type: PetType;

  @IsOptional()
  @IsString()
  customType?: string;

  @IsOptional()
  @IsString()
  @IsIn(["small", "medium", "large"])
  size?: PetSize;
}

const OCCUPATION_VALUES = [
  "student",
  "young-professional",
  "freelancer-remote-worker",
  "business-owner",
  "family-professional",
  "other",
] as const;

const FAMILY_STATUS_VALUES = [
  "just-me",
  "couple",
  "couple-with-children",
  "single-parent",
  "friends-flatmates",
] as const;

const CHILDREN_COUNT_VALUES = [
  "no",
  "yes-1-child",
  "yes-2-children",
  "yes-3-plus-children",
] as const;

const isValidMultiSelectCsv = (
  value: unknown,
  allowedValues: readonly string[],
): boolean => {
  if (value === undefined || value === null || value === "") return true;
  if (typeof value !== "string") return false;

  const selectedValues = value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  return selectedValues.every((item) => allowedValues.includes(item));
};

function IsMultiSelectCsv(
  allowedValues: readonly string[],
  validationOptions?: ValidationOptions,
) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: "isMultiSelectCsv",
      target: object.constructor,
      propertyName,
      constraints: [allowedValues],
      options: validationOptions,
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          const [allowed] = args.constraints as [readonly string[]];
          return isValidMultiSelectCsv(value, allowed);
        },
      },
    });
  };
}

export class CreatePreferencesDto {
  // ==================== LIFESTYLE PREFERENCES (NEW STEP BEFORE LOCATION) ====================

  @ApiPropertyOptional({
    description: "User occupation/professional status",
    example: "young-professional",
    enum: OCCUPATION_VALUES,
  })
  @IsOptional()
  @IsMultiSelectCsv(OCCUPATION_VALUES, {
    message:
      "occupation must be a comma-separated list of valid occupation values",
  })
  occupation?: string;

  @ApiPropertyOptional({
    description: "Family status - who will live in the property",
    example: "couple",
    enum: FAMILY_STATUS_VALUES,
  })
  @IsOptional()
  @IsMultiSelectCsv(FAMILY_STATUS_VALUES, {
    message:
      "family_status must be a comma-separated list of valid family status values",
  })
  family_status?: string;

  @ApiPropertyOptional({
    description: "Number of children",
    example: "no",
    enum: CHILDREN_COUNT_VALUES,
  })
  @IsOptional()
  @IsMultiSelectCsv(CHILDREN_COUNT_VALUES, {
    message:
      "children_count must be a comma-separated list of valid children count values",
  })
  children_count?: string;

  // ==================== STEP 1: LOCATION ====================

  @ApiPropertyOptional({
    description: "Preferred areas (London regions)",
    example: ["West", "East"],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferred_areas?: string[];

  @ApiPropertyOptional({
    description: "Preferred districts/boroughs",
    example: ["Camden", "Westminster"],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferred_districts?: string[];

  @ApiPropertyOptional({
    description: "Preferred address/area (free text)",
    example: "Central London",
  })
  @IsOptional()
  @IsString()
  preferred_address?: string;

  @ApiPropertyOptional({
    description: "Preferred metro stations (labels)",
    example: ["Central London", "King's Cross", "Oxford Circus"],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferred_metro_stations?: string[];

  // ==================== STEP 2: BUDGET & MOVE-IN ====================

  @ApiPropertyOptional({
    description: "Preferred move-in date",
    example: "2024-03-01",
  })
  @IsOptional()
  @IsDateString()
  move_in_date?: string;

  @ApiPropertyOptional({
    description: "Preferred move-out date",
    example: "2024-09-01",
  })
  @IsOptional()
  @IsDateString()
  move_out_date?: string;

  @ApiPropertyOptional({
    description: "Minimum rent price per month",
    example: 1500,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  min_price?: number;

  @ApiPropertyOptional({
    description: "Maximum rent price per month",
    example: 3000,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  max_price?: number;

  @ApiPropertyOptional({
    description:
      "Whether budget is flexible (tenant open to different price range)",
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  flexible_budget?: boolean;

  // ==================== STEP 3: PROPERTY & ROOMS ====================

  @ApiPropertyOptional({
    description: "Preferred property types (matches Property.property_type)",
    example: ["apartment", "flat", "studio"],
    enum: PROPERTY_TYPE_VALUES,
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @Transform(({ value }) =>
    Array.isArray(value) ? normalizeVocabularyList(value) : value,
  )
  @IsIn(PROPERTY_TYPE_VALUES, { each: true })
  property_types?: string[];

  @ApiPropertyOptional({
    description: "Preferred number of bedrooms",
    example: [1, 2, 3],
    type: [Number],
  })
  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  bedrooms?: number[];

  @ApiPropertyOptional({
    description: "Preferred number of bathrooms",
    example: [1, 2],
    type: [Number],
  })
  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  bathrooms?: number[];

  @ApiPropertyOptional({
    description: "Preferred furnishing types",
    example: ["furnished", "part_furnished"],
    enum: FURNISHING_VALUES,
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @Transform(({ value }) =>
    Array.isArray(value) ? normalizeVocabularyList(value) : value,
  )
  @IsIn(FURNISHING_VALUES, { each: true })
  furnishing?: string[];

  @ApiPropertyOptional({
    description: "Whether balcony is preferred",
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  balcony?: boolean;

  @ApiPropertyOptional({
    description: "Whether terrace is preferred",
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  terrace?: boolean;

  @ApiPropertyOptional({
    description: "Minimum square meters",
    example: 15,
  })
  @IsOptional()
  @Type(() => Number)
  @Transform(roundSquareMeters)
  @IsInt()
  @Min(0)
  min_square_meters?: number;

  @ApiPropertyOptional({
    description: "Maximum square meters",
    example: 500,
  })
  @IsOptional()
  @Type(() => Number)
  @Transform(roundSquareMeters)
  @IsInt()
  @Min(0)
  max_square_meters?: number;

  // ==================== STEP 4: BUILDING & DURATION ====================

  @ApiPropertyOptional({
    description: "Preferred building types",
    example: ["btr", "co_living"],
    enum: BUILDING_TYPE_VALUES,
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @Transform(({ value }) =>
    Array.isArray(value) ? normalizeVocabularyList(value) : value,
  )
  @IsIn(BUILDING_TYPE_VALUES, { each: true })
  building_types?: string[];

  @ApiPropertyOptional({
    description:
      "Preferred let duration - comma-separated multiselect of canonical tokens",
    example: "long_term,12_months",
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === "string" ? normalizeDurationList(value) : value,
  )
  @Matches(LET_DURATION_LIST_PATTERN, {
    message: `let_duration must be a comma-separated list of: ${LET_DURATION_VALUES.join(", ")}`,
  })
  let_duration?: string;

  @ApiPropertyOptional({
    description: "Bills preference",
    example: "included",
    enum: PREFERENCE_BILLS_VALUES,
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === "string" ? normalizeVocabularyValue(value) : value,
  )
  @IsIn(PREFERENCE_BILLS_VALUES)
  bills?: string;

  // ==================== STEP 5: TENANT TYPE ====================

  @ApiPropertyOptional({
    description: "Tenant types",
    example: ["family", "sharers"],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tenant_types?: string[];

  // ==================== STEP 6: PETS ====================

  @ApiPropertyOptional({
    description: "Whether tenant needs pet-friendly property",
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  pet_policy?: boolean;

  @ApiPropertyOptional({
    description: "Tenant's pets (matches Property.pets structure)",
    example: [{ type: "dog", size: "small" }],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PetDto)
  pets?: PetDto[];

  @ApiPropertyOptional({
    description: "Number of pets",
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  number_of_pets?: number;

  // ==================== STEP 7: AMENITIES ====================

  @ApiPropertyOptional({
    description: "Preferred amenities",
    example: ["Gym", "Co-working", "Parking"],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  amenities?: string[];

  // ==================== STEP 7b: PROPERTY AMENITIES (apartment-level features) ====================

  @ApiPropertyOptional({
    description: "Preferred apartment-level features (kitchen, bathroom, storage, etc.)",
    example: ["Dishwasher", "Rainfall shower", "Fibre broadband"],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  property_amenities?: string[];

  // ==================== STEP 8: HOBBIES ====================

  @ApiPropertyOptional({
    description: "User's hobbies and interests",
    example: ["Reading", "Cooking", "Fitness"],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  hobbies?: string[];

  // ==================== STEP 9: LIVING ENVIRONMENT ====================

  @ApiPropertyOptional({
    description: "Ideal living environment preferences",
    example: ["quiet-professional", "social-friendly"],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ideal_living_environment?: string[];

  @ApiPropertyOptional({
    description: "Smoking preference",
    example: "no",
    enum: [
      "no",
      "yes",
      "no-but-okay",
      "no-prefer-non-smoking",
      "no-preference",
    ],
  })
  @IsOptional()
  @IsIn([
    "no",
    "yes",
    "no-but-okay",
    "no-prefer-non-smoking",
    "no-preference",
    "",
    null,
  ])
  smoker?: string;

  // ==================== STEP 10: ABOUT YOU ====================

  @ApiPropertyOptional({
    description: "Additional information about the user",
    example: "I'm a quiet professional who enjoys cooking and reading.",
  })
  @IsOptional()
  @IsString()
  additional_info?: string;

  // ==================== LEGACY FIELDS (for backward compatibility) ====================

  @ApiPropertyOptional({ description: "Secondary location (legacy)" })
  @IsOptional()
  @IsString()
  secondary_location?: string;

  @ApiPropertyOptional({ description: "Min bedrooms (legacy)" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10)
  min_bedrooms?: number;

  @ApiPropertyOptional({ description: "Max bedrooms (legacy)" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10)
  max_bedrooms?: number;

  @ApiPropertyOptional({ description: "Min bathrooms (legacy)" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10)
  min_bathrooms?: number;

  @ApiPropertyOptional({ description: "Max bathrooms (legacy)" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10)
  max_bathrooms?: number;

  @ApiPropertyOptional({ description: "Designer furniture (legacy)" })
  @IsOptional()
  @IsBoolean()
  designer_furniture?: boolean;
}
