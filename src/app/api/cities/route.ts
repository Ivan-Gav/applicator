import { type NextRequest, NextResponse } from "next/server";
import { getGeonamesCityIndex } from "@/adapters/geonames/cities";
import { requireUser } from "@/app/auth/_utils/require-user";
import { CITY_SEARCH_PARAM } from "@/app/routes";
import { searchCities } from "@/domain/city/search";

/** Cities the city field offers for one search. */
const SHOWN_CITY_COUNT = 8;

/** The cities of the reference list matching `q`, best first; the list itself stays here. */
export async function GET(request: NextRequest) {
  await requireUser();
  const search = request.nextUrl.searchParams.get(CITY_SEARCH_PARAM) ?? "";

  return NextResponse.json(searchCities(getGeonamesCityIndex(), search, SHOWN_CITY_COUNT));
}
