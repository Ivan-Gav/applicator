import { type NextRequest, NextResponse } from "next/server";
import { createApplicationRepositoryForRequest } from "@/adapters/supabase/application.repository";
import { requireUser } from "@/app/auth/_utils/require-user";
import { SOURCE_SEARCH_PARAM } from "@/app/routes";
import { knownSources } from "@/domain/source/known-sources";
import { suggestSources } from "@/domain/source/rules";

/** Sources the source field offers for one search. */
const SHOWN_SOURCE_COUNT = 8;

/** The known sources and the user's own matching `q`, best first. */
export async function GET(request: NextRequest) {
  const user = await requireUser();
  const search = request.nextUrl.searchParams.get(SOURCE_SEARCH_PARAM) ?? "";
  const repository = await createApplicationRepositoryForRequest();
  const used = await repository.listDistinctValues(user.id, "source");

  return NextResponse.json(suggestSources(knownSources, used, search, SHOWN_SOURCE_COUNT));
}
