import { enterDemo } from "@/app/auth/actions";
import { placeDataSource, SOURCE_REPOSITORY_URL } from "@/app/routes";
import { LandingPage } from "@/ui/landing/LandingPage";
import { AppFooter } from "@/ui/shell/AppFooter";
import { AppHeader } from "@/ui/shell/AppHeader";

// Static: reads no session and no data, so it is built once and served as a file.
export default function Home() {
  return (
    <>
      <AppHeader />
      <main className="flex flex-1 flex-col">
        <LandingPage enterDemo={enterDemo} repositoryHref={SOURCE_REPOSITORY_URL} />
      </main>
      <AppFooter sourceHref={SOURCE_REPOSITORY_URL} placeData={placeDataSource} />
    </>
  );
}
